/**
 * Profile Curator — Google Drive Folder Service
 *
 * Provides folder browsing, searching, URL/ID resolution, and resume file
 * summaries for the authenticated user's Google Drive.
 */

/**
 * Lists subfolders inside a given parent folder (or My Drive root if parentId is empty).
 * @param {string=} parentId Optional Drive folder ID.
 * @returns {{ currentFolder: Object, breadcrumbs: Object[], folders: Object[], hasMore: boolean }}
 */
function listDriveFolders(parentId) {
  assertAuthorizedUser_();

  var targetFolder;
  var isRoot = !parentId || parentId === 'root';

  try {
    targetFolder = isRoot
      ? DriveApp.getRootFolder()
      : DriveApp.getFolderById(parentId);
  } catch (err) {
    throw new Error('Unable to access the requested Google Drive folder.');
  }

  var folders = [];
  var iterator = targetFolder.getFolders();
  var count = 0;
  var hasMore = false;

  while (iterator.hasNext()) {
    if (count >= CONFIG.MAX_FOLDERS_PER_PAGE) {
      hasMore = true;
      break;
    }
    var folder = iterator.next();
    if (!folder.isTrashed()) {
      folders.push(serializeFolderSummary_(folder));
      count++;
    }
  }

  folders.sort(function (a, b) {
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });

  return {
    currentFolder: {
      id: targetFolder.getId(),
      name: isRoot ? 'My Drive' : targetFolder.getName(),
      isRoot: isRoot,
      url: targetFolder.getUrl()
    },
    breadcrumbs: buildBreadcrumbs_(targetFolder),
    folders: folders,
    hasMore: hasMore
  };
}

/**
 * Searches non-trashed folders in the user's Google Drive by name.
 * @param {string} query
 * @returns {{ query: string, folders: Object[], hasMore: boolean }}
 */
function searchDriveFolders(query) {
  assertAuthorizedUser_();

  var cleaned = String(query || '').trim();
  if (!cleaned) {
    return { query: '', folders: [], hasMore: false };
  }

  var escaped = cleaned.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  var searchQuery =
    "mimeType = 'application/vnd.google-apps.folder' and trashed = false and title contains '" +
    escaped +
    "'";

  var folders = [];
  var iterator = DriveApp.searchFolders(searchQuery);
  var count = 0;
  var hasMore = false;

  while (iterator.hasNext()) {
    if (count >= CONFIG.MAX_FOLDERS_PER_PAGE) {
      hasMore = true;
      break;
    }
    var folder = iterator.next();
    folders.push(serializeFolderSummary_(folder));
    count++;
  }

  folders.sort(function (a, b) {
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });

  return {
    query: cleaned,
    folders: folders,
    hasMore: hasMore
  };
}

/**
 * Resolves a Google Drive folder from a folder ID or full Google Drive URL,
 * and returns detailed metadata including supported resume file counts.
 * @param {string} folderIdOrUrl
 * @returns {Object} Detailed folder object.
 */
function getFolderDetails(folderIdOrUrl) {
  assertAuthorizedUser_();

  var folderId = extractFolderId_(folderIdOrUrl);
  if (!folderId) {
    throw new Error('Please provide a valid Google Drive folder ID or URL.');
  }

  var folder;
  try {
    folder = DriveApp.getFolderById(folderId);
  } catch (err) {
    throw new Error(
      'Folder not found or you do not have permission to access it.'
    );
  }

  if (folder.isTrashed()) {
    throw new Error('The selected folder is in the Trash.');
  }

  var stats = inspectFolderFiles_(folder);
  var breadcrumbs = buildBreadcrumbs_(folder);
  var pathString = breadcrumbs
    .map(function (b) {
      return b.name;
    })
    .join(' / ');

  return {
    id: folder.getId(),
    name: folder.getName(),
    url: folder.getUrl(),
    path: pathString,
    lastUpdated: formatDate_(folder.getLastUpdated()),
    totalFiles: stats.totalFiles,
    resumeCount: stats.resumeCount,
    sampleFiles: stats.sampleFiles
  };
}

/**
 * Extracts a Drive folder ID from either a raw ID or a Drive URL.
 * @param {string} input
 * @returns {string}
 */
function extractFolderId_(input) {
  var text = String(input || '').trim();
  if (!text) return '';

  // Match /folders/<ID>
  var folderMatch = text.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch) return folderMatch[1];

  // Match ?id=<ID> or &id=<ID>
  var paramMatch = text.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (paramMatch) return paramMatch[1];

  // Raw Drive ID
  if (/^[a-zA-Z0-9_-]{10,}$/.test(text)) {
    return text;
  }

  return '';
}

/**
 * Serializes basic metadata for a Drive folder row.
 * @param {GoogleAppsScript.Drive.Folder} folder
 * @returns {Object}
 */
function serializeFolderSummary_(folder) {
  return {
    id: folder.getId(),
    name: folder.getName(),
    url: folder.getUrl(),
    lastUpdated: formatDate_(folder.getLastUpdated())
  };
}

/**
 * Builds a breadcrumb path from My Drive root down to the given folder.
 * @param {GoogleAppsScript.Drive.Folder} folder
 * @returns {Object[]}
 */
function buildBreadcrumbs_(folder) {
  var rootId = DriveApp.getRootFolder().getId();
  var chain = [];
  var current = folder;
  var guard = 0;

  while (current && guard < 12) {
    var isRoot = current.getId() === rootId;
    chain.unshift({
      id: isRoot ? 'root' : current.getId(),
      name: isRoot ? 'My Drive' : current.getName()
    });
    if (isRoot) break;

    var parents = current.getParents();
    current = parents.hasNext() ? parents.next() : null;
    guard++;
  }

  if (chain.length === 0 || chain[0].id !== 'root') {
    chain.unshift({ id: 'root', name: 'My Drive' });
  }

  return chain;
}

/**
 * Counts files and supported resume documents inside a folder (non-recursive).
 * @param {GoogleAppsScript.Drive.Folder} folder
 * @returns {{ totalFiles: number, resumeCount: number, sampleFiles: Object[] }}
 */
function inspectFolderFiles_(folder) {
  var files = folder.getFiles();
  var totalFiles = 0;
  var resumeCount = 0;
  var sampleFiles = [];

  while (files.hasNext()) {
    var file = files.next();
    if (file.isTrashed()) continue;

    totalFiles++;
    var mime = file.getMimeType();
    var isResume = CONFIG.SUPPORTED_RESUME_MIMES.indexOf(mime) !== -1;
    if (isResume) {
      resumeCount++;
      if (sampleFiles.length < 8) {
        sampleFiles.push({
          id: file.getId(),
          name: file.getName(),
          mimeType: mime,
          sizeKb: Math.max(1, Math.round(file.getSize() / 1024))
        });
      }
    }
  }

  return {
    totalFiles: totalFiles,
    resumeCount: resumeCount,
    sampleFiles: sampleFiles
  };
}

/**
 * Formats a Date object into a concise human-readable string.
 * @param {Date} date
 * @returns {string}
 */
function formatDate_(date) {
  if (!date) return '';
  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone() || 'UTC',
    'MMM d, yyyy'
  );
}
