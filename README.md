# FinTrack

Aplicação web full stack de gestão financeira pessoal. O FinTrack ajudará a controlar
receitas, despesas fixas e variáveis, parcelamentos e metas, com uma visão clara dos
próximos meses.

## Estado atual

**Fase 7 — Projeção financeira**

- React, TypeScript e Vite;
- Express e TypeScript;
- TypeORM com `better-sqlite3`;
- Tailwind CSS;
- ESLint, Prettier e Vitest;
- cadastro, login, sessão persistente e logout;
- rotas privadas e isolamento da identidade pelo backend;
- categorias padrão e personalizadas por usuário;
- CRUD de receitas e despesas com valores inteiros em centavos;
- filtros por mês, ano, período, tipo e categoria;
- dashboard mensal com disponibilidade, receitas, despesas, compromissos, valor guardado,
  categorias, próximos pagamentos, parcelamentos e lançamentos recentes;
- compras parceladas com cronograma individual, pagamentos e reabertura;
- acompanhamento de parcelas pagas, atrasadas, saldo restante e último vencimento;
- receitas e despesas recorrentes com vigência, ativação e opção de projeção;
- agenda mensal prevista, calculada no backend sem gerar lançamentos antecipadamente;
- planejamento mensal inspirado em planilha, separado em receitas, despesas fixas,
  parcelas, despesas variáveis e valor disponível;
- projeção de 6 ou 12 meses com renda esperada, contas mensais, parcelas futuras e eventos
  de quitação;
- health check integrado entre frontend, API e banco.

## Autenticação

- senhas protegidas com Argon2id;
- tokens de sessão aleatórios armazenados apenas como hash no SQLite;
- cookie `HttpOnly`, `SameSite=Lax` e `Secure` em produção;
- proteção CSRF nas ações autenticadas;
- rate limiting nos endpoints públicos de autenticação;
- respostas de login que não revelam se um e-mail está cadastrado.

As rotas da API são declaradas centralmente em `backend/src/route.ts`. Controllers tratam
HTTP e services concentram regras de negócio e persistência transacional.

## Requisitos

- Node.js 24 ou versão LTS compatível;
- npm 11 ou superior.

## Executando localmente

```bash
npm install
cp backend/.env.example backend/.env
npm run dev
```

No Windows PowerShell, crie o arquivo de ambiente com:

```powershell
Copy-Item backend/.env.example backend/.env
```

O frontend ficará disponível em `http://localhost:5173` e a API em
`http://localhost:3000`.

O valor de `SESSION_SECRET` do `.env.example` é apenas ilustrativo. Em produção ele deverá
ser substituído por um segredo aleatório com pelo menos 32 caracteres.

## Scripts

```bash
npm run dev
npm run build
npm run typecheck
npm run lint
npm run format:check
npm test
```

Os comandos de migration estão disponíveis no workspace `backend`.

```bash
npm run db:migration:show --workspace @fintrack/backend
npm run db:migration:run --workspace @fintrack/backend
npm run db:migration:revert --workspace @fintrack/backend
```

`synchronize` permanece desativado. Alterações do schema são feitas por migrations
versionadas. As migrations atuais criam `users`, `auth_accounts`, `sessions`, `categories`,
`transactions`, `installment_purchases`, `installments` e `recurring_transactions`. O servidor
executa as migrations pendentes ao iniciar. As migrations preservam os lançamentos existentes.

Valores monetários são persistidos como centavos inteiros. A data de um lançamento é uma
data financeira no formato `AAAA-MM-DD`, separada dos timestamps técnicos de criação e
atualização.

## Endpoints atuais

```text
GET  /api/health
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/session
POST /api/auth/logout
GET  /api/me

GET    /api/categories
POST   /api/categories
PATCH  /api/categories/:id
DELETE /api/categories/:id

GET    /api/transactions
POST   /api/transactions
GET    /api/transactions/:id
PATCH  /api/transactions/:id
DELETE /api/transactions/:id

GET /api/dashboard?month=AAAA-MM
GET /api/projection?startMonth=AAAA-MM&months=6

GET    /api/installment-purchases
POST   /api/installment-purchases
GET    /api/installment-purchases/:id
PATCH  /api/installment-purchases/:id
DELETE /api/installment-purchases/:id
PATCH  /api/installments/:id/pay
PATCH  /api/installments/:id/reopen

GET    /api/recurring-transactions
POST   /api/recurring-transactions
GET    /api/recurring-transactions/occurrences
GET    /api/recurring-transactions/:id
PATCH  /api/recurring-transactions/:id
DELETE /api/recurring-transactions/:id
```

`GET /api/transactions` aceita `month`, `year`, `startDate`, `endDate`, `type` e
`categoryId`. Filtros mensais, anuais e por período não devem ser combinados entre si.

Todas as consultas financeiras obtêm o `userId` da sessão autenticada. Um identificador de
usuário enviado pelo cliente não é usado para definir a propriedade dos dados.

## Regras do dashboard

O dashboard reúne o planejamento e os lançamentos do mês sem transformar a tela em um
relatório técnico. **Disponível** é a soma das rendas mensais e entradas registradas, menos
contas fixas, gastos variáveis e parcelas. **Ainda comprometido** mostra contas fixas e
parcelas do mês que ainda não foram pagas. **Guardado** corresponde às despesas da categoria
`Investimentos`.

Uma parcela paga por fora da fatura entra pela despesa criada no dia do pagamento. Uma parcela
do cartão paga fica apenas no acompanhamento, porque a saída entra pelo lançamento da fatura.
Uma parcela ainda pendente entra pelo vencimento. Essas fontes não são somadas para a mesma
parcela. O resumo também mostra despesas por categoria, até oito compromissos do mês, saldo
restante dos parcelamentos e os cinco lançamentos mais recentes.

## Regras da projeção financeira

A projeção é calculada no backend e não cria registros futuros no banco. Ela aceita um mês
inicial e um período de 1 a 24 meses; a interface oferece atalhos simples para 6 ou 12 meses.
Cada mês apresenta renda esperada, contas mensais, parcelas, total comprometido e disponível
estimado, sempre em centavos inteiros.

Somente itens mensais ativos e marcados para projeção são considerados. Parcelas já pagas são
ignoradas, inclusive quando foram quitadas antecipadamente. Gastos variáveis não entram porque
seu valor futuro ainda é desconhecido. Ao encontrar a última parcela pendente de uma compra,
o sistema informa deterministicamente o mês da quitação e o valor mensal que deixará de ficar
comprometido.

Essa é uma estimativa baseada nas regras atuais, não uma garantia de saldo bancário. Alterar
um item mensal, parcelamento ou pagamento invalida a projeção exibida e força um novo cálculo.

## Regras dos parcelamentos

Uma compra possui descrição, categoria de despesa, valor total em centavos, quantidade de
parcelas (1 a 360), primeiro vencimento e forma de pagamento. `DIRECT` representa uma parcela
paga por fora da fatura; `CREDIT_CARD` representa uma parcela já contabilizada no lançamento
da fatura do cartão. Cada parcela deve ter ao menos um centavo. Compra e parcelas são criadas
na mesma transação do banco.

No primeiro cadastro, `paidInstallments` pode informar quantas parcelas iniciais já foram
quitadas. Elas entram como histórico pago, sem gerar despesas retroativas nem concentrar
pagamentos antigos no mês atual. O valor deve ficar entre zero e a quantidade total de parcelas.

O valor base é a divisão inteira do total pela quantidade. Cada centavo excedente é
adicionado às primeiras parcelas: R$ 100,00 em três vezes gera R$ 33,34, R$ 33,33 e
R$ 33,33. A soma sempre corresponde ao total.

Os vencimentos mensais mantêm o dia original. Quando esse dia não existe no mês, usam o
último dia válido: 31/01 → 28/02 → 31/03 (29/02 em ano bissexto). Datas financeiras
permanecem strings `AAAA-MM-DD`; o dia de referência para atraso e pagamentos usa
`America/Sao_Paulo`. Uma parcela só fica atrasada no dia seguinte ao vencimento.

`PAID` é derivado de `paidAt`; `PENDING` e `OVERDUE` são calculados na consulta, sem jobs
de atualização diária. Pago, restante, próxima parcela e percentual também são calculados.
O último vencimento representa o término previsto do cronograma, e não uma garantia de
quitação quando há parcelas em atraso.

Em `DIRECT`, o pagamento cria exatamente uma despesa vinculada na data financeira atual; ao
reabrir, essa despesa é removida. Em `CREDIT_CARD`, pagar e reabrir alteram somente o status da
parcela, pois a saída financeira pertence ao lançamento manual da fatura. Nos dois casos,
`paidAt` é um timestamp UTC e as operações são atômicas e idempotentes. Parcelas pendentes
continuam visíveis no módulo de parcelamentos, no planejamento e nas projeções.

Despesas vinculadas são gerenciadas pela parcela, sem edição ou exclusão manual no CRUD de
lançamentos. Uma compra paga em `DIRECT` pode ser corrigida para `CREDIT_CARD`; nessa mudança,
somente as despesas automáticas das parcelas são removidas e a fatura manual é preservada.
O caminho inverso exige reabrir primeiro as parcelas. Os demais dados de compras com pagamentos
não podem ser editados, nem a compra pode ser excluída, até que as parcelas sejam reabertas.
Categorias vinculadas a compras não podem ser excluídas ou ter seu tipo alterado. Alterar total,
quantidade ou primeiro vencimento de uma compra sem pagamentos regenera seu cronograma.

Exemplo de cadastro (a sessão e o cabeçalho `x-csrf-token` são obrigatórios):

```json
{
  "description": "Notebook",
  "categoryId": "UUID-da-categoria-de-despesa",
  "totalAmount": 10000,
  "installmentCount": 3,
  "firstDueDate": "2027-01-31",
  "paymentMethod": "CREDIT_CARD"
}
```

Os endpoints de pagamento e reabertura recebem `{}` como corpo JSON. Para testar na
interface: **Parcelamentos → Novo parcelamento → Ver parcelas → Marcar paga → Reabrir**.
Confira a alteração correspondente em **Lançamentos** e no resumo do mês atual.

`npm test` cobre distribuição dos centavos, calendários, status, isolamento multiusuário,
pagamentos simultâneos, rollback de falhas e preservação de lançamentos na migration.
O teste de interface exercita cadastro, pagamento e reabertura com API simulada.

## Regras das recorrências

Cada regra mensal pertence a um usuário e possui descrição, categoria, tipo (`INCOME` ou
`EXPENSE`), valor em centavos, dia do mês (1 a 31), data inicial, data final opcional,
ativação e inclusão nas projeções. A categoria deve pertencer ao mesmo usuário e ter o
mesmo tipo da regra. Categorias usadas por recorrências são protegidas contra exclusão e
troca de tipo, mesmo se a regra estiver inativa.

Datas financeiras são strings `AAAA-MM-DD`. Dias 29, 30 e 31 são ajustados ao último dia
válido de meses menores e retomam o dia original nos meses seguintes. A vigência é
inclusiva: uma regra que começa em 16/01 e ocorre no dia 15 tem sua primeira ocorrência
em 15/02. Uma data final em 15/03 inclui a ocorrência desse dia.

A agenda é uma previsão calculada em memória a partir das regras atuais, inclusive quando
se consulta um mês passado. Editar, excluir ou desativar uma regra recalcula essa previsão.
O histórico real permanece em `transactions`: cadastrar uma recorrência ou consultar sua
agenda não cria despesas, receitas nem ocorrências persistidas. O registro de recebimentos
e pagamentos efetivos continua manual em **Lançamentos** nesta fase.

Na interface, essas regras não aparecem como um módulo técnico de “recorrências”. A página
**Planejamento** usa a lógica da planilha original: renda e contas fixas são itens mensais;
lançamentos avulsos aparecem como entradas extras ou despesas variáveis; parcelas com
vencimento no mês entram entre os compromissos fixos. Uma despesa gerada pelo pagamento de
parcela é excluída da soma de variáveis, evitando contagem duplicada.

Uma regra inativa não produz ocorrências. `includeInProjection: false` mantém a regra na
agenda comum, mas a exclui de consultas com `projectionOnly=true`. Essa opção prepara os
dados para a projeção financeira sem remover o item do planejamento mensal.

`GET /api/recurring-transactions/occurrences` aceita:

- `month=2028-02`, convertido em 01/02 a 29/02;
- ou `startDate=2026-01-01&endDate=2026-03-31` (ambas obrigatórias quando usadas);
- `projectionOnly=true` ou `false`, opcional, com padrão `false`.

Sem filtro de datas, utiliza o mês atual de `America/Sao_Paulo`. Não combine `month` com
um período. Cada consulta cobre no máximo 24 meses-calendário, com limites inclusivos.
A resposta contém `expectedIncome`, `expectedExpense`, `expectedBalance` e `occurrences`,
com valores inteiros em centavos. Os totais são de recorrências esperadas, e não o saldo
disponível nem confirmação de pagamento.

Exemplo de cadastro:

```json
{
  "description": "Internet",
  "categoryId": "UUID-da-categoria-de-despesa",
  "type": "EXPENSE",
  "amount": 9990,
  "dayOfMonth": 31,
  "startDate": "2026-01-01",
  "endDate": null,
  "active": true,
  "includeInProjection": true
}
```

`active` e `includeInProjection` assumem `true` no cadastro quando omitidos. `endDate`
assume `null`; envie `null` em uma edição para remover o término. Para ativar ou desativar,
use `PATCH /api/recurring-transactions/:id` com `{ "active": true }` ou `false`. Todas as
mutações exigem sessão e CSRF. As declarações das rotas permanecem em `backend/src/route.ts`.

Para conferir: **Planejamento → Novo item mensal**, cadastre uma despesa fixa no dia 31 com
início em 01/01/2026 e consulte fevereiro e março de 2026. Os vencimentos serão 28/02 e
31/03. Em **Gerenciar itens mensais**, pause o item e confirme que ele sai do mês. Os testes
cobrem essas regras, isolamento entre usuários, composição do valor disponível e o fluxo de
interface com API simulada.

## Estrutura

```text
fintrack/
├── frontend/
├── backend/
└── README.md
```

O deploy será definido posteriormente, com AWS Lightsail como opção principal para manter
o frontend, a API e o SQLite no mesmo servidor.
