const File = require('../../src/model/File');
const FileHelper = require('../../src/helper/FileHelper');

afterEach(() => jest.restoreAllMocks());

test('removeTagsFromUserFiles only pulls the given tags, scoped to the owner', () => {
  const updateMany = jest.spyOn(File, 'updateMany').mockReturnValue();

  FileHelper.removeTagsFromUserFiles('user-1', ['a', 'b'], ['x', 'y']);

  expect(updateMany).toHaveBeenCalledWith(
    { owner: 'user-1', _id: { $in: ['a', 'b'] } },
    { $pullAll: { tags: ['x', 'y'] }, $set: { lastInteraction: expect.any(Date) } }
  );
});
