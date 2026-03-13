# Solicitação Web - Notificação por e-mail

Este projeto contém um script Google Apps Script para enviar e-mail quando um novo pedido é registrado na aba **SOLICITACAO**.

## Por que você pode não ter recebido e-mail antes

Somente o gatilho `Ao enviar formulário` não cobre todos os cenários (ex.: quando a linha entra por integração, importação ou edição manual).

Por isso o script agora tem duas formas de envio:

1. `onFormSubmit` (imediato, quando há envio de formulário).
2. `verificarNovosPedidos` (varredura de segurança para encontrar linhas ainda não notificadas).

## O que o script envia

Destino:

- `christian.sardo@ciahering.com.br`

Campos no corpo:

- número do pedido (`Num pedido`)
- requisitante (`Requisitante`)
- setor (prioriza `Centro custo: 71105`)
- itens (prioriza `Item`, fallback `Desc`)
- quantidade (`Quantidade`)

## Cabeçalhos considerados na aba `SOLICITACAO`

- Num pedido
- Data Solicitação
- Item
- Desc
- Depósito
- Requisitante
- Quantidade
- UN
- STATUS
- Centro custo: 71105

## Como configurar (obrigatório)

1. Abra a planilha no Google Sheets.
2. Vá em **Extensões > Apps Script** e cole o conteúdo de `Code.gs`.
3. Salve o projeto.
4. Em **Gatilhos**, adicione:
   - Gatilho 1:
     - Função: `onFormSubmit`
     - Origem do evento: **Da planilha**
     - Tipo de evento: **Ao enviar formulário**
   - Gatilho 2 (recomendado):
     - Função: `verificarNovosPedidos`
     - Origem do evento: **Baseado em tempo**
     - Frequência: **a cada 5 minutos** (ou 10 minutos)
5. Conceda as permissões solicitadas pelo Google.

## Importante

- O script evita e-mails duplicados usando uma chave do pedido salva em `ScriptProperties`.
- Para testar rapidamente, execute manualmente `verificarNovosPedidos` no editor do Apps Script.
