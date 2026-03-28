const conflictDetection = require('../../src/utils/conflictDetection');

describe('Conflict Detection - Version Mismatch', () => {
  test('returns no conflict when client version matches server version', () => {
    const result = conflictDetection.checkVersionConflict(5, 5);
    expect(result.hasConflict).toBe(false);
  });

  test('returns conflict when client version is behind server version', () => {
    const result = conflictDetection.checkVersionConflict(3, 5);
    expect(result.hasConflict).toBe(true);
    expect(result.code).toBe('VERSION_MISMATCH');
    expect(result.serverVersion).toBe(5);
    expect(result.clientVersion).toBe(3);
  });

  test('returns conflict when client version is ahead of server version', () => {
    const result = conflictDetection.checkVersionConflict(7, 5);
    expect(result.hasConflict).toBe(true);
    expect(result.code).toBe('VERSION_MISMATCH');
  });

  test('handles version 0 correctly (new card)', () => {
    const result = conflictDetection.checkVersionConflict(0, 0);
    expect(result.hasConflict).toBe(false);
  });

  test('detects conflict when client is at version 0 but server has advanced', () => {
    const result = conflictDetection.checkVersionConflict(0, 3);
    expect(result.hasConflict).toBe(true);
    expect(result.serverVersion).toBe(3);
    expect(result.clientVersion).toBe(0);
  });

  test('applies last-write-wins: increments version after successful write', () => {
    const currentVersion = 4;
    const newVersion = conflictDetection.incrementVersion(currentVersion);
    expect(newVersion).toBe(5);
  });

  test('clamps position to valid range', () => {
    expect(conflictDetection.clampPosition(-1, 5)).toBe(0);
    expect(conflictDetection.clampPosition(10, 5)).toBe(5);
    expect(conflictDetection.clampPosition(3, 5)).toBe(3);
  });

  test('sanitizes patch to only allowed fields', () => {
    const patch = {
      title: 'New title',
      description: 'New desc',
      maliciousField: 'attack',
      version: 999,
      _id: 'spoofed'
    };
    const sanitized = conflictDetection.sanitizePatch(patch);
    expect(sanitized.title).toBe('New title');
    expect(sanitized.description).toBe('New desc');
    expect(sanitized.maliciousField).toBeUndefined();
    expect(sanitized.version).toBeUndefined();
    expect(sanitized._id).toBeUndefined();
  });
});
