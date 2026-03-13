/**
 * Dispara e-mails quando um novo pedido é registrado na aba "SOLICITACAO".
 *
 * Estratégia:
 * - onFormSubmit(e): tenta enviar imediatamente quando houver envio de formulário.
 * - verificarNovosPedidos(): varredura de segurança para enviar e-mails pendentes
 *   (útil quando linhas são inseridas por integração/importação e não por formulário).
 */
const NOTIFICATION_EMAIL = 'christian.sardo@ciahering.com.br';
const REQUEST_SHEET_NAME = 'SOLICITACAO';
const SCRIPT_PROPERTIES = PropertiesService.getScriptProperties();
const SENT_KEYS_PROPERTY = 'SENT_REQUEST_KEYS';

/**
 * Mapeia cada campo lógico para possíveis cabeçalhos reais da planilha.
 */
const HEADER_ALIASES = {
  numeroPedido: ['num pedido', 'numero do pedido', 'n pedido'],
  requisitante: ['requisitante'],
  setor: ['centro custo: 71105', 'setor', 'centro custo', 'departamento', 'deposito'],
  itens: ['item', 'itens', 'desc', 'descricao'],
  quantidade: ['quantidade', 'qtd'],
};

/**
 * Envia e-mail quando há envio de formulário.
 * @param {GoogleAppsScript.Events.SheetsOnFormSubmit} e
 */
function onFormSubmit(e) {
  if (!e || !e.range) {
    return;
  }

  const sheet = e.range.getSheet();
  if (!isRequestSheet_(sheet)) {
    return;
  }

  const headerMap = getHeaderMap_(sheet);
  const rowValues = getRowValues_(e, sheet);
  processRequestRow_(headerMap, rowValues);
}

/**
 * Varredura de segurança para processar linhas ainda não notificadas.
 * Recomendado criar gatilho de tempo (ex.: a cada 5 minutos).
 */
function verificarNovosPedidos() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(REQUEST_SHEET_NAME);

  if (!sheet) {
    return;
  }

  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) {
    return;
  }

  const headerMap = getHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, lastRow - 1, lastColumn).getValues();

  rows.forEach((rowValues) => {
    processRequestRow_(headerMap, rowValues);
  });
}

/**
 * Processa uma linha do pedido e envia e-mail se ainda não tiver sido enviado.
 * @param {Object<string, number>} headerMap
 * @param {Array<string>} rowValues
 */
function processRequestRow_(headerMap, rowValues) {
  const numeroPedido = getFieldValue_(headerMap, rowValues, HEADER_ALIASES.numeroPedido);
  const requisitante = getFieldValue_(headerMap, rowValues, HEADER_ALIASES.requisitante);
  const setor = getFieldValue_(headerMap, rowValues, HEADER_ALIASES.setor);
  const item = getFieldValue_(headerMap, rowValues, HEADER_ALIASES.itens);
  const quantidade = getFieldValue_(headerMap, rowValues, HEADER_ALIASES.quantidade);

  const requestKey = buildRequestKey_(numeroPedido, requisitante, setor, item, quantidade);
  if (wasRequestAlreadySent_(requestKey)) {
    return;
  }

  const subject = `Novo pedido na planilha SOLICITACAO #${numeroPedido}`;
  const body = [
    'Um novo pedido foi registrado na planilha SOLICITACAO.',
    '',
    `Número do pedido: ${numeroPedido}`,
    `Requisitante: ${requisitante}`,
    `Setor: ${setor}`,
    `Itens: ${item}`,
    `Quantidade: ${quantidade}`,
  ].join('\n');

  MailApp.sendEmail({
    to: NOTIFICATION_EMAIL,
    subject,
    body,
  });

  markRequestAsSent_(requestKey);
}

/**
 * Cria um mapa de cabeçalho normalizado -> índice da coluna.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @returns {Object<string, number>}
 */
function getHeaderMap_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  return headers.reduce((map, header, index) => {
    const normalizedHeader = normalizeHeader_(header);
    if (normalizedHeader) {
      map[normalizedHeader] = index;
    }
    return map;
  }, {});
}

/**
 * Obtém os valores da linha enviada.
 * @param {GoogleAppsScript.Events.SheetsOnFormSubmit} e
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @returns {Array<string>}
 */
function getRowValues_(e, sheet) {
  if (e.values && e.values.length) {
    return e.values;
  }
  return sheet.getRange(e.range.getRow(), 1, 1, sheet.getLastColumn()).getValues()[0];
}

/**
 * Retorna o valor do primeiro cabeçalho encontrado entre os aliases.
 * @param {Object<string, number>} headerMap
 * @param {Array<string>} rowValues
 * @param {Array<string>} aliases
 * @returns {string}
 */
function getFieldValue_(headerMap, rowValues, aliases) {
  for (let i = 0; i < aliases.length; i += 1) {
    const normalizedAlias = normalizeHeader_(aliases[i]);
    const colIndex = headerMap[normalizedAlias];

    if (colIndex !== undefined && rowValues[colIndex] !== undefined && rowValues[colIndex] !== '') {
      return String(rowValues[colIndex]);
    }
  }

  return '(não informado)';
}

/**
 * Define se a aba é a aba de pedidos.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @returns {boolean}
 */
function isRequestSheet_(sheet) {
  return normalizeHeader_(sheet.getName()) === normalizeHeader_(REQUEST_SHEET_NAME);
}

/**
 * Gera uma chave idempotente para evitar e-mails duplicados.
 * @returns {string}
 */
function buildRequestKey_(numeroPedido, requisitante, setor, item, quantidade) {
  return [numeroPedido, requisitante, setor, item, quantidade]
    .map((part) => normalizeHeader_(part))
    .join('|');
}

/**
 * Verifica se o pedido já foi enviado.
 * @param {string} requestKey
 * @returns {boolean}
 */
function wasRequestAlreadySent_(requestKey) {
  const sentKeys = getSentRequestKeys_();
  return Boolean(sentKeys[requestKey]);
}

/**
 * Marca pedido como enviado.
 * @param {string} requestKey
 */
function markRequestAsSent_(requestKey) {
  const sentKeys = getSentRequestKeys_();
  sentKeys[requestKey] = true;
  SCRIPT_PROPERTIES.setProperty(SENT_KEYS_PROPERTY, JSON.stringify(sentKeys));
}

/**
 * Obtém mapa de pedidos já enviados.
 * @returns {Object<string, boolean>}
 */
function getSentRequestKeys_() {
  const raw = SCRIPT_PROPERTIES.getProperty(SENT_KEYS_PROPERTY);
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

/**
 * Remove acentuação e normaliza texto para comparação de cabeçalhos.
 * @param {string} value
 * @returns {string}
 */
function normalizeHeader_(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
