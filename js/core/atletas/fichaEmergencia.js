/**
 * js/atletas/fichaEmergencia.js
 * Geração nativa de Fichas de Emergência (individual e em lote) em PDF A4
 * replicando fielmente o modelo oficial do PSAAC (Época 2026/2027).
 */

import { apiRequest } from '../core/api.js';

const APOLICE_SEGURO = 'AG66493846, Companhia de Seguros Fidelidade, SA';

function valOuTraco(v, fallback = '-') {
  const s = (v === null || v === undefined) ? '' : String(v).trim();
  return s !== '' ? s : fallback;
}

function labelDocId(tipoDoc) {
  const clean = String(tipoDoc || '').replace(/:/g, '').trim();
  if (!clean || clean === '-' || clean === 'Cartão de Cidadão' || clean === 'Cartão Cidadão') {
    return 'Nº Cartão Cidadão:';
  }
  return (clean.startsWith('Nº') ? clean : `Nº ${clean}`) + ':';
}

function temSeguroAfl(papel) {
  if (!papel) return false;
  const insc = papel.docs?.inscritoAfl;
  const lic = String(papel.docs?.licencaAfl || '').trim();
  if (insc === true || insc === 'Sim' || insc === 'Inscrito' || insc === 'TRUE') return true;
  if (lic !== '' && lic !== '-') return true;
  return false;
}

function quebrarTexto(texto, font, fontSize, maxWidth) {
  const str = String(texto || '-').replace(/\r?\n/g, ' ');
  if (font.widthOfTextAtSize(str, fontSize) <= maxWidth) return [str];

  const palavras = str.split(' ');
  const linhas = [];
  let atual = '';

  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (font.widthOfTextAtSize(teste, fontSize) <= maxWidth) {
      atual = teste;
    } else {
      if (atual) linhas.push(atual);
      atual = p;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : ['-'];
}

async function carregarLogoBytes() {
  try {
    const resp = await fetch('logo.png');
    if (!resp.ok) return null;
    return await resp.arrayBuffer();
  } catch {
    return null;
  }
}

async function carregarFotoMembroEmbutida(pdfDoc, fileId, cacheFotos) {
  if (!fileId) return null;
  if (cacheFotos.has(fileId)) return cacheFotos.get(fileId);

  try {
    const resp = await apiRequest({
      modulo: 'ATLETAS',
      action: 'obterFotoMembroBase64',
      fileId
    });
    const foto = resp?.foto;
    if (!foto?.base64Data) {
      cacheFotos.set(fileId, null);
      return null;
    }
    const bytes = Uint8Array.from(atob(foto.base64Data), c => c.charCodeAt(0));
    const img = foto.mimeType.includes('png')
      ? await pdfDoc.embedPng(bytes)
      : await pdfDoc.embedJpg(bytes);
    cacheFotos.set(fileId, img);
    return img;
  } catch {
    cacheFotos.set(fileId, null);
    return null;
  }
}

/**
 * Gera um PDF multipágina A4 com uma página por item de `listaItens`
 * Cada item tem: { membro, papel }
 */
export async function gerarPdfFichasEmergencia(listaItens, onProgress = null) {
  if (!window.PDFLib) {
    throw new Error('Biblioteca PDF-Lib não carregada. Verifica a ligação à internet.');
  }

  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const pdfDoc = await PDFDocument.create();
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const logoBytes = await carregarLogoBytes();
  const logoImg = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;
  const cacheFotos = new Map();

  // Paleta fiel ao modelo Excel
  const corSecaoBg = rgb(0.204, 0.224, 0.251);    // #343940
  const corSubSecaoBg = rgb(0.914, 0.922, 0.933); // #E9EBEE
  const corLabelBg = rgb(0.941, 0.953, 0.961);    // #F0F3F5
  const corLabelTxt = rgb(0.216, 0.255, 0.318);   // #374151
  const corValTxt = rgb(0.059, 0.086, 0.165);     // #0F162A
  const corBorda = rgb(0.82, 0.85, 0.88);
  const corAvisoBg = rgb(0.953, 0.953, 0.953);    // #F3F3F3
  const corAvisoTxt = rgb(0.4, 0.0, 0.0);         // #660000

  const pageW = 595.28; // A4 retrato
  const pageH = 841.89;
  const marginX = 36;
  const contentW = pageW - marginX * 2; // 523.28

  for (let i = 0; i < listaItens.length; i++) {
    const { membro, papel } = listaItens[i];
    if (onProgress) {
      onProgress(i + 1, listaItens.length, membro.nomeCompleto);
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    let y = pageH - 32;

    const desenharCelula = (x, topY, w, h, opts = {}) => {
      const {
        bg = null,
        texto = '',
        bold = false,
        size = 8.5,
        color = corValTxt,
        align = 'left',
        padX = 6,
        border = true
      } = opts;

      if (bg) {
        page.drawRectangle({ x, y: topY - h, width: w, height: h, color: bg });
      }
      if (border) {
        page.drawRectangle({
          x,
          y: topY - h,
          width: w,
          height: h,
          borderColor: corBorda,
          borderWidth: 0.6
        });
      }

      if (texto !== null && texto !== undefined && texto !== '') {
        const f = bold ? fontBold : fontReg;
        const maxW = Math.max(w - padX * 2, 20);
        const linhas = quebrarTexto(texto, f, size, maxW).slice(0, 2);
        const lineH = size + 2.5;
        const totalTxtH = linhas.length * lineH;
        let startY = topY - (h - totalTxtH) / 2 - size + 1.5;

        linhas.forEach((ln, idx) => {
          const tw = f.widthOfTextAtSize(ln, size);
          let tx = x + padX;
          if (align === 'center') tx = x + (w - tw) / 2;
          else if (align === 'right') tx = x + w - padX - tw;
          page.drawText(ln, {
            x: Math.max(x + 3, tx),
            y: startY - idx * lineH,
            size,
            font: f,
            color
          });
        });
      }
    };

    // CABEÇALHO DO CLUBE
    const headerH = 68;
    if (logoImg) {
      const dims = logoImg.scaleToFit(56, 56);
      page.drawImage(logoImg, {
        x: marginX + 6,
        y: y - headerH + (headerH - dims.height) / 2,
        width: dims.width,
        height: dims.height
      });
    }

    page.drawText('PÓVOA DE SANTO ADRIÃO ATLÉTICO CLUBE', {
      x: marginX + 74,
      y: y - 28,
      size: 13.5,
      font: fontBold,
      color: rgb(0.03, 0.35, 0.18)
    });
    page.drawText('FICHA DE EMERGÊNCIA OFICIAL - ÉPOCA 2026/2027', {
      x: marginX + 74,
      y: y - 46,
      size: 10.5,
      font: fontBold,
      color: corValTxt
    });

    y -= headerH + 8;

    // SECÇÃO 1: IDENTIFICAÇÃO E FILIAÇÃO
    const secH = 20;
    desenharCelula(marginX, y, contentW, secH, {
      bg: corSecaoBg,
      texto: '1. DADOS DE IDENTIFICAÇÃO E FILIAÇÃO',
      bold: true,
      size: 9,
      color: rgb(1, 1, 1)
    });
    y -= secH;

    const fotoW = 104;
    const leftW = contentW - fotoW;
    const lblW = 102;
    const valW = leftW - lblW;
    const halfLblW = 86;
    const halfVal1 = (leftW - lblW - halfLblW) / 2;
    const halfVal2 = leftW - lblW - halfLblW - halfVal1;
    const rowH = 21;

    // Caixa da Foto (7 linhas de altura: Nome até Nº Utente)
    const fotoBoxH = rowH * 7;
    page.drawRectangle({
      x: marginX + leftW,
      y: y - fotoBoxH,
      width: fotoW,
      height: fotoBoxH,
      color: rgb(0.975, 0.978, 0.985),
      borderColor: corBorda,
      borderWidth: 0.6
    });

    const fotoImg = await carregarFotoMembroEmbutida(pdfDoc, membro.fotoId, cacheFotos);
    if (fotoImg) {
      const dims = fotoImg.scaleToFit(fotoW - 10, fotoBoxH - 10);
      page.drawImage(fotoImg, {
        x: marginX + leftW + (fotoW - dims.width) / 2,
        y: y - fotoBoxH + (fotoBoxH - dims.height) / 2,
        width: dims.width,
        height: dims.height
      });
    } else {
      const semFoto = 'SEM FOTO';
      const tw = fontBold.widthOfTextAtSize(semFoto, 8);
      page.drawText(semFoto, {
        x: marginX + leftW + (fotoW - tw) / 2,
        y: y - fotoBoxH / 2,
        size: 8,
        font: fontBold,
        color: rgb(0.55, 0.58, 0.62)
      });
    }

    // Linha 1: Nome Completo
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Nome Completo:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, valW, rowH, { texto: valOuTraco(membro.nomeCompleto), bold: true });
    y -= rowH;

    // Linha 2: Nº Sócio | Escalão
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Nº Sócio:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, halfVal1, rowH, { texto: valOuTraco(membro.numeroSocio) });
    desenharCelula(marginX + lblW + halfVal1, y, halfLblW, rowH, { bg: corLabelBg, texto: 'Escalão:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW + halfVal1 + halfLblW, y, halfVal2, rowH, { texto: valOuTraco(papel?.escalao) });
    y -= rowH;

    // Linha 3: Cargo / Inscrição | Data Nascimento
    const cargoOuInsc = papel?.categoria === 'TREINADOR'
      ? valOuTraco(papel?.cargo, 'Treinador')
      : valOuTraco(papel?.tipoInscricao, 'Atleta');
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Cargo / Inscrição:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, halfVal1, rowH, { texto: cargoOuInsc });
    desenharCelula(marginX + lblW + halfVal1, y, halfLblW, rowH, { bg: corLabelBg, texto: 'Data Nascimento:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW + halfVal1 + halfLblW, y, halfVal2, rowH, { texto: valOuTraco(membro.dataNascimento) });
    y -= rowH;

    // Linha 4: Telemóvel
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Telemóvel:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, valW, rowH, { texto: valOuTraco(membro.telemovel) });
    y -= rowH;

    // Linha 5: E-mail
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'E-mail:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, valW, rowH, { texto: valOuTraco(membro.email) });
    y -= rowH;

    // Linha 6: Morada / Local
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Morada / Local:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, valW, rowH, { texto: valOuTraco(membro.morada) });
    y -= rowH;

    // Linha 7: Documento ID | Nº Utente Saúde
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: labelDocId(membro.tipoDocId), bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, halfVal1, rowH, { texto: valOuTraco(membro.numeroCC) });
    desenharCelula(marginX + lblW + halfVal1, y, halfLblW, rowH, { bg: corLabelBg, texto: 'Nº Utente Saúde:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW + halfVal1 + halfLblW, y, halfVal2, rowH, { texto: valOuTraco(membro.numeroUtente) });
    y -= rowH;

    // Linha 8 (largura total): Seguro AFL | Licença AFL
    const seguroTxt = temSeguroAfl(papel) ? APOLICE_SEGURO : '-';
    const licLblW = 74;
    const licValW = 86;
    const segValW = contentW - lblW - licLblW - licValW;
    desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: 'Seguro AFL:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW, y, segValW, rowH, { texto: seguroTxt });
    desenharCelula(marginX + lblW + segValW, y, licLblW, rowH, { bg: corLabelBg, texto: 'Licença AFL:', bold: true, color: corLabelTxt });
    desenharCelula(marginX + lblW + segValW + licLblW, y, licValW, rowH, { texto: valOuTraco(papel?.docs?.licencaAfl) });
    y -= rowH + 8;

    // SECÇÃO 2: INFORMAÇÕES CLÍNICAS E SAÚDE
    desenharCelula(marginX, y, contentW, secH, {
      bg: corSecaoBg,
      texto: '2. INFORMAÇÕES CLÍNICAS E SAÚDE',
      bold: true,
      size: 9,
      color: rgb(1, 1, 1)
    });
    y -= secH;

    const clinicaLinhas = [
      ['Doenças Crónicas:', valOuTraco(membro.doencasCronicas, 'Nenhuma registada')],
      ['Medicação Regular:', valOuTraco(membro.medicacaoRegular, 'Nenhuma registada')],
      ['Alergias:', valOuTraco(membro.alergias, 'Nenhuma registada')],
      ['Observações:', valOuTraco(membro.obsSaude, 'Sem observações')]
    ];

    clinicaLinhas.forEach(([lbl, val]) => {
      desenharCelula(marginX, y, lblW, rowH, { bg: corLabelBg, texto: lbl, bold: true, color: corLabelTxt });
      desenharCelula(marginX + lblW, y, contentW - lblW, rowH, { texto: val });
      y -= rowH;
    });
    y -= 8;

    // SECÇÃO 3: CONTACTOS DE EMERGÊNCIA
    desenharCelula(marginX, y, contentW, secH, {
      bg: corSecaoBg,
      texto: '3. CONTACTOS DE EMERGÊNCIA',
      bold: true,
      size: 9,
      color: rgb(1, 1, 1)
    });
    y -= secH;

    const blocosContactos = [
      { titulo: '1º Contacto de Emergência (Principal)', dados: membro.contactos?.c1 || {} },
      { titulo: '2º Contacto de Emergência', dados: membro.contactos?.c2 || {} },
      { titulo: '3º Contacto de Emergência (Outro Contacto)', dados: membro.contactos?.c3 || {} }
    ];

    const cLbl1 = 84;
    const cVal1 = 148;
    const cLbl2 = 88;
    const cVal2 = contentW - cLbl1 - cVal1 - cLbl2;
    const subH = 17;
    const cRowH = 19.5;
    const cRowObsH = 26;

    blocosContactos.forEach(({ titulo, dados }) => {
      desenharCelula(marginX, y, contentW, subH, {
        bg: corSubSecaoBg,
        texto: `• ${titulo}`,
        bold: true,
        size: 8.5,
        color: corValTxt
      });
      y -= subH;

      // Parentesco | Nome Completo
      desenharCelula(marginX, y, cLbl1, cRowH, { bg: corLabelBg, texto: 'Parentesco:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1, y, cVal1, cRowH, { texto: valOuTraco(dados.parentesco) });
      desenharCelula(marginX + cLbl1 + cVal1, y, cLbl2, cRowH, { bg: corLabelBg, texto: 'Nome Completo:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1 + cVal1 + cLbl2, y, cVal2, cRowH, { texto: valOuTraco(dados.nome) });
      y -= cRowH;

      // Telemóvel | E-mail
      desenharCelula(marginX, y, cLbl1, cRowH, { bg: corLabelBg, texto: 'Telemóvel:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1, y, cVal1, cRowH, { texto: valOuTraco(dados.telemovel) });
      desenharCelula(marginX + cLbl1 + cVal1, y, cLbl2, cRowH, { bg: corLabelBg, texto: 'E-mail:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1 + cVal1 + cLbl2, y, cVal2, cRowH, { texto: valOuTraco(dados.email) });
      y -= cRowH;

      // Observação | Morada
      desenharCelula(marginX, y, cLbl1, cRowObsH, { bg: corLabelBg, texto: 'Observação:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1, y, cVal1, cRowObsH, { texto: valOuTraco(dados.obs) });
      desenharCelula(marginX + cLbl1 + cVal1, y, cLbl2, cRowObsH, { bg: corLabelBg, texto: 'Morada:', bold: true, color: corLabelTxt });
      desenharCelula(marginX + cLbl1 + cVal1 + cLbl2, y, cVal2, cRowObsH, { texto: valOuTraco(dados.morada) });
      y -= cRowObsH;
    });

    y -= 8;

    // RODAPÉ DE EMERGÊNCIA
    desenharCelula(marginX, y, contentW, 24, {
      bg: corAvisoBg,
      texto: 'Esta folha deve ser entregue ao socorrista no momento de emergência',
      bold: true,
      size: 9,
      color: corAvisoTxt,
      align: 'center'
    });
  }

  const pdfBytes = await pdfDoc.save();
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < pdfBytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, pdfBytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
