/**
 * Profile Curator — Domain Authentication & Access Control
 *
 * Enforces that only authenticated users with an email belonging to
 * CONFIG.ALLOWED_DOMAINS can access the application or invoke server RPCs.
 */

/**
 * Returns the current signed-in user's authentication state.
 * @returns {{ authorized: boolean, email: string, domain: string, displayName: string, initials: string, allowedDomains: string[], reason: string }}
 */
function getAuthContext() {
  var rawEmail = '';
  try {
    rawEmail = (Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  } catch (err) {
    rawEmail = '';
  }

  var allowedDomains = CONFIG.ALLOWED_DOMAINS.map(function (d) {
    return d.trim().toLowerCase().replace(/^@/, '');
  });

  if (!rawEmail) {
    return {
      authorized: false,
      email: '',
      domain: '',
      displayName: '',
      initials: '',
      allowedDomains: allowedDomains,
      reason: 'NO_SESSION'
    };
  }

  var parts = rawEmail.split('@');
  var localPart = parts[0] || '';
  var domain = parts.length === 2 ? parts[1] : '';
  var isAllowed = domain !== '' && allowedDomains.indexOf(domain) !== -1;

  var displayName = formatDisplayName_(localPart);
  var initials = extractInitials_(displayName || localPart);

  return {
    authorized: isAllowed,
    email: rawEmail,
    domain: domain,
    displayName: displayName,
    initials: initials,
    allowedDomains: allowedDomains,
    reason: isAllowed ? 'OK' : 'DOMAIN_NOT_ALLOWED'
  };
}

/**
 * Server-side guard invoked at the start of every client-callable function.
 * Throws an Error if the caller is not an authorized Triwin domain user.
 * @returns {Object} Auth context for the authorized user.
 */
function assertAuthorizedUser_() {
  var auth = getAuthContext();
  if (!auth.authorized) {
    throw new Error(
      'Access denied. Please sign in with a valid @' +
        auth.allowedDomains.join(' or @') +
        ' account.'
    );
  }
  return auth;
}

/**
 * Converts an email local part (e.g. "john.doe") into a readable name ("John Doe").
 * @param {string} localPart
 * @returns {string}
 */
function formatDisplayName_(localPart) {
  if (!localPart) return '';
  return localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map(function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Extracts up to 2 uppercase initials from a display name.
 * @param {string} name
 * @returns {string}
 */
function extractInitials_(name) {
  if (!name) return 'U';
  var parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}
