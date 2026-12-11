/**
 * js/core/attachments.js
 * Utilitários transversais para leitura de ficheiros em Base64 e
 * pré-visualização universal do Google Drive via modal nativo (.modal-overlay).
 */

export function lerFicheiroComoBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data: base64
      });
    };
    reader.onerror = () => reject(new Error('Falha ao ler o ficheiro local.'));
    reader.readAsDataURL(file);
  });
}

export function abrirPreviewDrive(fileId, titulo = 'Pré-visualização de Documento') {
  if (!fileId) return;

  let modal = document.getElementById('modalDrivePreview');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modalDrivePreview';
    modal.className = 'modal-overlay hidden';
    modal.style.zIndex = '1500'; // Acima de outros modais abertos
    modal.innerHTML = `
      <div class="modal-card" style="max-width: 960px; height: 88vh;">
        <div class="modal-header">
          <h2 id="drivePreviewTitle" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 12px;"></h2>
          <button type="button" id="btnFecharDrivePreview" class="close-btn" title="Fechar">&times;</button>
        </div>
        <div style="flex: 1; background: #0f172a; position: relative; border-radius: 0 0 12px 12px; overflow: hidden;">
          <iframe id="drivePreviewFrame" src="" style="width: 100%; height: 100%; border: 0;" allow="autoplay"></iframe>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const fechar = () => {
      modal.classList.add('hidden');
      modal.querySelector('#drivePreviewFrame').src = '';
    };

    modal.querySelector('#btnFecharDrivePreview').addEventListener('click', fechar);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) fechar();
    });
  }

  modal.querySelector('#drivePreviewTitle').textContent = titulo;
  modal.querySelector('#drivePreviewFrame').src = `https://drive.google.com/file/d/${fileId}/preview`;
  modal.classList.remove('hidden');
}
