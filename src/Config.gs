/**
 * Profile Curator — Application Configuration
 *
 * Update ALLOWED_DOMAINS below if your organization uses a different
 * Triwin Google Workspace domain (e.g., 'triwin.in', 'triwin.co').
 */
const CONFIG = {
  APP_NAME: 'Profile Curator',
  APP_SUBTITLE: 'Talent Intelligence & Resume Screening',
  ALLOWED_DOMAINS: ['triwin.com','triwin.in'],
  MAX_JD_LENGTH: 50000,
  SUPPORTED_RESUME_MIMES: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.google-apps.document',
    'text/plain'
  ],
  MAX_FOLDERS_PER_PAGE: 50
};
