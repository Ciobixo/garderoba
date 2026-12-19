function download(file) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = file.name;
  link.click();
  // A large backup needs a moment before its address can be dropped.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Opens the share sheet, or downloads where sharing files is not possible. False when the sheet was closed. */
export async function shareFile(file) {
  if (!navigator.canShare?.({ files: [file] })) {
    download(file);
    return true;
  }
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    if (error.name === 'AbortError') return false;
    throw error;
  }
}
