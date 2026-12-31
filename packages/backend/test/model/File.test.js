const { Types } = require('mongoose');
const File = require('../../src/model/File');
const Bookmark = require('../../src/model/Bookmark');
const Share = require('../../src/model/Share');

// Real models, only the MongoDB driver calls are stubbed: the FileService
// tests mock deleteOne(), so they can't tell whether these hooks work.
describe('deleting a file document', () => {
  let file;

  beforeEach(() => {
    const deleted = { acknowledged: true, deletedCount: 1 };
    jest.spyOn(File.collection, 'deleteOne').mockResolvedValue(deleted);
    jest.spyOn(Bookmark.collection, 'deleteMany').mockResolvedValue(deleted);
    jest.spyOn(Share.collection, 'deleteMany').mockResolvedValue(deleted);
    file = File.hydrate({ _id: new Types.ObjectId(), owner: new Types.ObjectId(), name: 'a.mp3' });
  });

  afterEach(() => jest.restoreAllMocks());

  // Regression test: the hooks passed a callback to deleteMany(), which
  // Mongoose 9 rejects, so every delete failed after removing the file.
  test("also deletes its owner's bookmarks and its shares", async () => {
    await file.deleteOne();

    expect(File.collection.deleteOne).toHaveBeenCalledTimes(1);
    expect(Bookmark.collection.deleteMany.mock.calls[0][0]).toEqual({ owner: file.owner, file: file._id });
    expect(Share.collection.deleteMany.mock.calls[0][0]).toEqual({ fileId: file._id });
  });

  test('reports a failure to clean up', async () => {
    Share.collection.deleteMany.mockRejectedValue(new Error('db down'));
    await expect(file.deleteOne()).rejects.toThrow('db down');
  });
});
