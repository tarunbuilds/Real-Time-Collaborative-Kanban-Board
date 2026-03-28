const ALLOWED_PATCH_FIELDS = ['title', 'description', 'labels', 'assignees', 'dueDate'];

const checkVersionConflict = (clientVersion, serverVersion) => {
  if (clientVersion === serverVersion) {
    return { hasConflict: false };
  }
  return {
    hasConflict: true,
    code: 'VERSION_MISMATCH',
    reason: 'Version conflict detected',
    serverVersion,
    clientVersion
  };
};

const incrementVersion = (currentVersion) => {
  return currentVersion + 1;
};

const clampPosition = (position, maxLength) => {
  return Math.min(Math.max(position, 0), maxLength);
};

const sanitizePatch = (patch) => {
  const sanitized = {};
  ALLOWED_PATCH_FIELDS.forEach(field => {
    if (patch[field] !== undefined) {
      sanitized[field] = patch[field];
    }
  });
  return sanitized;
};

module.exports = {
  checkVersionConflict,
  incrementVersion,
  clampPosition,
  sanitizePatch,
  ALLOWED_PATCH_FIELDS
};
