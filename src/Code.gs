/**
 * Profile Curator — Web App Entry Point & Server RPCs
 */

/**
 * Serves the Profile Curator Web App.
 * @returns {GoogleAppsScript.HTML.HtmlOutput}
 */
function doGet() {
  var template = HtmlService.createTemplateFromFile('Index');
  template.auth = getAuthContext();
  template.config = {
    appName: CONFIG.APP_NAME,
    appSubtitle: CONFIG.APP_SUBTITLE,
    maxJdLength: CONFIG.MAX_JD_LENGTH,
    allowedDomains: CONFIG.ALLOWED_DOMAINS
  };

  return template
    .evaluate()
    .setTitle(CONFIG.APP_NAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Includes partial HTML files (CSS / JS) into the main template.
 * @param {string} filename
 * @returns {string}
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Validates and registers a Profile Curation request from the UI.
 * @param {{ folderId: string, jobDescription: string }} payload
 * @returns {Object} Confirmation summary with folder details and JD metrics.
 */
function submitCurationRequest(payload) {
  var auth = assertAuthorizedUser_();

  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid request payload.');
  }

  var folderId = String(payload.folderId || '').trim();
  var jobDescription = String(payload.jobDescription || '');

  if (!folderId) {
    throw new Error('Please select a Google Drive folder containing candidate profiles.');
  }

  var trimmedJd = jobDescription.trim();
  if (!trimmedJd) {
    throw new Error('Please paste a Job Description before continuing.');
  }

  if (jobDescription.length > CONFIG.MAX_JD_LENGTH) {
    throw new Error(
      'Job Description exceeds the maximum limit of ' +
        CONFIG.MAX_JD_LENGTH.toLocaleString() +
        ' characters.'
    );
  }

  var folderDetails = getFolderDetails(folderId);
  var wordCount = trimmedJd.split(/\s+/).filter(Boolean).length;
  var requestId = 'PC-' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd-HHmmss');

  Logger.log(
    JSON.stringify({
      event: 'CURATION_REQUEST_SUBMITTED',
      requestId: requestId,
      user: auth.email,
      folderId: folderDetails.id,
      folderName: folderDetails.name,
      resumeCount: folderDetails.resumeCount,
      jdCharCount: jobDescription.length,
      jdWordCount: wordCount
    })
  );

  return {
    requestId: requestId,
    submittedAt: Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone() || 'UTC',
      'MMM d, yyyy · h:mm a'
    ),
    submittedBy: auth.email,
    folder: folderDetails,
    jdStats: {
      characters: jobDescription.length,
      words: wordCount
    }
  };
}
