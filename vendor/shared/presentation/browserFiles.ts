import { presentationMime } from '../file-preview/office/format';
import { downloadBlob } from '../remote-chat/views/fileDownloadTarget';
import { checkPresentationCopy, copyFilename } from './files';

export async function savePresentationCopy(name: string, bytes: Uint8Array) {
  checkPresentationCopy(bytes);
  const file = new Blob([bytes.slice().buffer], { type: presentationMime });
  downloadBlob(file, copyFilename(name));
  return true;
}
