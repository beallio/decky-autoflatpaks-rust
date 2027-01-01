use std::{
    fs::{self, Metadata},
    io::{self, Error, ErrorKind},
    os::unix::fs::{MetadataExt, symlink},
    path::{Component, Path, PathBuf},
};

use rustix::fs::{AtFlags, CWD, RenameFlags, Timespec, Timestamps, renameat_with, utimensat};

fn metadata(path: &Path) -> io::Result<Option<Metadata>> {
    match path.symlink_metadata() {
        Ok(meta) => Ok(Some(meta)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn directory(path: &Path) -> io::Result<bool> {
    match metadata(path)? {
        Some(meta) if !meta.is_dir() => Err(Error::other(format!(
            "Not a real directory: {}",
            path.display()
        ))),
        meta => Ok(meta.is_some()),
    }
}

pub fn external_root(location: &str) -> io::Result<Option<PathBuf>> {
    if matches!(location, "home" | "/home") {
        return Ok(None);
    }
    let path = Path::new(location);
    let allowed = |p: &Path| {
        [Path::new("/run/media"), Path::new("/mnt")]
            .iter()
            .any(|base| p.starts_with(base) && p != *base)
    };
    if !allowed(path) || path.components().any(|c| c == Component::ParentDir) {
        return Err(Error::other("Choose a drive below /run/media or /mnt"));
    }
    let mut root = path.canonicalize()?;
    if !allowed(&root) || !root.is_dir() {
        return Err(Error::other("Invalid drive directory"));
    }
    for part in [".steamos", "autoflatpaks", "appdata"] {
        root.push(part);
        directory(&root)?;
    }
    Ok(Some(root))
}

pub fn home_root(home: &Path) -> io::Result<PathBuf> {
    if !home.is_absolute() {
        return Err(Error::other("DECKY_USER_HOME is not set"));
    }
    let root = home.join(".var/app");
    directory(&root)?;
    Ok(root)
}

pub fn list(home: &Path, location: &str) -> io::Result<Vec<String>> {
    let root = external_root(location)?.unwrap_or(home_root(home)?);
    if !directory(&root)? {
        return Ok(Vec::new());
    }
    let mut apps = Vec::new();
    for entry in fs::read_dir(root)? {
        let entry = entry?;
        if entry.file_type()?.is_dir()
            && let Ok(name) = entry.file_name().into_string()
        {
            apps.push(name);
        }
    }
    apps.sort_unstable();
    Ok(apps)
}

pub struct Prepared {
    link: Option<PathBuf>,
    target: PathBuf,
    created: bool,
}

impl Prepared {
    pub fn rollback(self) -> io::Result<()> {
        if let Some(link) = self.link
            && fs::read_link(&link)? == self.target
        {
            fs::remove_file(link)?;
        }
        if self.created
            && let Err(e) = fs::remove_dir(self.target)
            && e.kind() != ErrorKind::DirectoryNotEmpty
        {
            return Err(e);
        }
        Ok(())
    }
}

pub fn prepare(home: &Path, location: &str, app: &str) -> io::Result<Option<Prepared>> {
    let Some(root) = external_root(location)? else {
        return Ok(None);
    };
    let home = home_root(home)?;
    fs::create_dir_all(&home)?;
    fs::create_dir_all(&root)?;
    let target = root.join(app);
    let link = home.join(app);
    let need_link = metadata(&link)?.is_none();
    let created = !directory(&target)?;
    if created {
        fs::create_dir(&target)?;
    }
    if need_link && let Err(e) = symlink(&target, &link) {
        if created {
            let _ = fs::remove_dir(&target);
        }
        return Err(e);
    }
    Ok(Some(Prepared {
        link: need_link.then_some(link),
        target,
        created,
    }))
}

// Build the merged tree off to the side. Never write through an existing link or hard link.
fn copy_tree(src: &Path, dest: &Path, existing: Option<&Path>) -> io::Result<()> {
    let meta = src.symlink_metadata()?;
    if meta.is_symlink() {
        symlink(fs::read_link(src)?, dest)?;
    } else if meta.is_file() {
        let mut input = fs::File::open(src)?;
        let mut output = fs::File::create_new(dest)?;
        io::copy(&mut input, &mut output)?;
        output.set_permissions(meta.permissions())?;
        output.sync_all()?;
    } else if meta.is_dir() {
        fs::create_dir(dest)?;
        for entry in fs::read_dir(src)? {
            let entry = entry?;
            let name = entry.file_name();
            let old = existing.map(|dir| dir.join(&name));
            let merge = match old.as_deref() {
                Some(path) if metadata(path)?.is_some_and(|m| m.is_dir()) => Some(path),
                _ => None,
            };
            copy_tree(&entry.path(), &dest.join(name), merge)?;
        }
        if let Some(existing) = existing {
            for entry in fs::read_dir(existing)? {
                let entry = entry?;
                let child = dest.join(entry.file_name());
                if metadata(&child)?.is_none() {
                    copy_tree(&entry.path(), &child, None)?;
                }
            }
        }
        fs::set_permissions(dest, meta.permissions())?;
    } else {
        return Err(Error::other(format!(
            "Cannot copy special file: {}",
            src.display()
        )));
    }
    let times = Timestamps {
        last_access: Timespec {
            tv_sec: meta.atime(),
            tv_nsec: meta.atime_nsec(),
        },
        last_modification: Timespec {
            tv_sec: meta.mtime(),
            tv_nsec: meta.mtime_nsec(),
        },
    };
    utimensat(CWD, dest, &times, AtFlags::SYMLINK_NOFOLLOW)?;
    Ok(())
}

pub fn migrate(home: &Path, app: &str, source: &str, destination: &str) -> io::Result<()> {
    let home = home_root(home)?;
    let from = external_root(source)?.unwrap_or_else(|| home.clone());
    let to = external_root(destination)?.unwrap_or_else(|| home.clone());
    move_entry(&home.join(app), &from.join(app), &to.join(app))
}

fn move_entry(home: &Path, src: &Path, dest: &Path) -> io::Result<()> {
    if !directory(src)? {
        return Err(Error::other("AppData source not found"));
    }
    if src.starts_with(dest) || dest.starts_with(src) {
        return Err(Error::other(
            "Source and destination must be separate directories",
        ));
    }
    let home_meta = metadata(home)?;
    if home != src
        && home_meta
            .as_ref()
            .is_some_and(|m| !(m.is_symlink() || home == dest && m.is_dir()))
    {
        return Err(Error::other("A separate home entry already exists"));
    }
    let existing = metadata(dest)?;
    if let Some(meta) = &existing
        && !(meta.is_dir() || home == dest && meta.is_symlink())
    {
        return Err(Error::other("Invalid destination entry"));
    }
    let parent = dest.parent().unwrap();
    fs::create_dir_all(parent)?;
    fs::create_dir_all(home.parent().unwrap())?;
    let staging = tempfile::tempdir_in(parent)?;
    let tree = staging.path().join("data");
    let merge = existing
        .as_ref()
        .is_some_and(Metadata::is_dir)
        .then_some(dest);
    copy_tree(src, &tree, merge)?;

    // Exchange publishes the whole tree atomically, even over a home symlink.
    let publish = |from: &Path, to: &Path| -> io::Result<()> {
        let flags = if existing.is_some() {
            RenameFlags::EXCHANGE
        } else {
            RenameFlags::NOREPLACE
        };
        renameat_with(CWD, from, CWD, to, flags)?;
        Ok(())
    };
    publish(&tree, dest)?;
    if home != dest {
        let link = tempfile::tempdir_in(home.parent().unwrap())?;
        let pending = link.path().join("link");
        let switch = symlink(dest, &pending).and_then(|()| {
            let flags = if home_meta.is_some() {
                RenameFlags::EXCHANGE
            } else {
                RenameFlags::NOREPLACE
            };
            renameat_with(CWD, &pending, CWD, home, flags)?;
            Ok(())
        });
        if let Err(e) = switch {
            publish(dest, &tree)?;
            return Err(e);
        }
        // When moving out of home the exchange put the source in the temporary directory.
        link.close()?;
    }
    if home != src {
        fs::remove_dir_all(src)?;
    }
    let cache = dest.join(".ld.so");
    if metadata(&cache)?.is_some_and(|m| m.is_dir()) {
        fs::remove_dir_all(cache)?;
    }
    staging.close()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::net::UnixListener;

    #[test]
    fn round_trip_merges_without_following_links() {
        let dir = tempfile::tempdir().unwrap();
        let home = dir.path().join("home/app");
        let drive = dir.path().join("drive/app");
        fs::create_dir_all(home.join(".ld.so")).unwrap();
        fs::create_dir_all(drive.join("config")).unwrap();
        fs::create_dir(home.join("config")).unwrap();
        fs::write(home.join("config/file"), "new").unwrap();
        fs::write(drive.join("config/file"), "old").unwrap();
        fs::write(drive.join("config/keep"), "keep").unwrap();
        symlink("missing", home.join("broken")).unwrap();
        move_entry(&home, &home, &drive).unwrap();
        assert_eq!(fs::read_link(&home).unwrap(), drive);
        assert_eq!(
            fs::read_to_string(drive.join("config/file")).unwrap(),
            "new"
        );
        assert!(!drive.join(".ld.so").exists());
        assert!(move_entry(&home, &home, &drive).is_err());
        move_entry(&home, &drive, &home).unwrap();
        assert!(!home.is_symlink());
        assert!(!drive.exists());
        assert_eq!(
            fs::read_to_string(home.join("config/keep")).unwrap(),
            "keep"
        );
        assert_eq!(
            fs::read_link(home.join("broken")).unwrap(),
            Path::new("missing")
        );
    }

    #[test]
    fn copy_failure_preserves_source_and_home_link() {
        let dir = tempfile::tempdir().unwrap();
        let home = dir.path().join("home");
        let src = dir.path().join("src");
        fs::create_dir(&src).unwrap();
        fs::write(src.join("data"), "safe").unwrap();
        symlink(&src, &home).unwrap();
        let _socket = UnixListener::bind(src.join("socket")).unwrap();
        assert!(move_entry(&home, &src, &home).is_err());
        assert_eq!(fs::read_link(&home).unwrap(), src);
        assert_eq!(fs::read_to_string(src.join("data")).unwrap(), "safe");
    }

    #[test]
    fn rejects_escaped_locations() {
        for path in ["/mnt", "/mnt/a/../b", "/run/media", "/tmp", "relative"] {
            assert!(external_root(path).is_err());
        }
    }
}
