// Pictures are stored as plain bytes. Safari keeps a stored Blob in a file of its own and can delete
// that file when the same record is saved again, which destroys the picture.

/** The form in which a record is stored. Fails when its picture can no longer be read. */
export async function packImage(record) {
  if (!(record.image instanceof Blob)) return record;
  const { type } = record.image;
  return { ...record, image: { type, bytes: await record.image.arrayBuffer() } };
}

/** The form used by the app; records from before this change still hold a Blob. */
export function unpackImage(record) {
  // A Blob has a method called "bytes", so only real bytes count.
  if (!(record?.image?.bytes instanceof ArrayBuffer)) return record;
  const { type, bytes } = record.image;
  return { ...record, image: new Blob([bytes], { type }) };
}
