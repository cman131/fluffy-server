const { ObjectId } = require('mongodb');
const { toObjectId } = require('../../data/database');

// withDatabase, the shared client and index creation are covered in shared-client.test.js.

describe('toObjectId', () => {
  it('converts a 24-character hex string', () => {
    const id = toObjectId('507f1f77bcf86cd799439011');
    expect(id).toBeInstanceOf(ObjectId);
    expect(id.toHexString()).toBe('507f1f77bcf86cd799439011');
  });

  it('returns null for anything else', () => {
    expect(toObjectId('abc')).toBeNull();
    expect(toObjectId('12charstring')).toBeNull();
    expect(toObjectId({ $ne: null })).toBeNull();
    expect(toObjectId(undefined)).toBeNull();
  });
});
