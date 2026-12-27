# FinTrack

Aplicação web full stack de gestão financeira pessoal. O FinTrack ajudará a controlar
receitas, despesas fixas e variáveis, parcelamentos e metas, com uma visão clara dos
próximos meses.

## Estado atual

**Fase 7 — Projeção financeira**

- React, TypeScript e Vite;
- Supabase (PostgreSQL e Auth) acessado direto do navegador;
- publicação no GitHub Pages;
- Tailwind CSS;
- ESLint, Prettier e Vitest;
- cadastro, login, sessão persistente, logout e redefinição de senha;
- rotas privadas e isolamento dos dados por usuário com Row Level Security;
- categorias padrão e personalizadas por usuário;
- CRUD de receitas e despesas com valores inteiros em centavos;
- filtros por mês, ano, período, tipo e categoria;
- dashboard mensal com disponibilidade, receitas, despesas, compromissos, valor guardado,
  categorias, próximos pagamentos, parcelamentos e lançamentos recentes;
- compras parceladas com cronograma individual, pagamentos e reabertura;
- acompanhamento de parcelas pagas, atrasadas, saldo restante e último vencimento;
- receitas e despesas recorrentes com vigência, ativação e opção de projeção;
- agenda mensal prevista, calculada sem gerar lançamentos antecipadamente;
- planejamento mensal inspirado em planilha, separado em receitas, despesas fixas,
  parcelas, despesas variáveis e valor disponível;
- projeção de 6 ou 12 meses com renda esperada, contas mensais, parcelas futuras e eventos
  de quitação.

## Arquitetura

O GitHub Pages só serve arquivos estáticos, então não há servidor próprio: o frontend
conversa diretamente com o Supabase.

- As contas ficam no Supabase Auth, que guarda apenas o hash bcrypt das senhas.
- Os dados ficam no schema `fintrack`, separado dos demais sistemas do mesmo projeto.
- O RLS garante, no banco, que cada usuário só acesse as próprias linhas. Visitantes sem
  login não têm acesso a nada.
- Parcelas são criadas, pagas e reabertas por funções SQL, para que a parcela e a despesa
  vinculada mudem sempre juntas.
- Dashboard, projeção e agenda são calculados no navegador a partir desses dados.

A pasta `backend` é a versão anterior, com Express e SQLite. O site não a utiliza mais.

### O que é compartilhado entre os sistemas do mesmo projeto Supabase

Os usuários são únicos por projeto: quem já tem conta em outro sistema entra no FinTrack com
o mesmo e-mail e senha, e redefinir a senha aqui vale para todos. Também são comuns os modelos
de e-mail, o SMTP e a exigência de confirmar o e-mail. Os dados do FinTrack não se misturam.

## Configurando o Supabase

1. **SQL Editor:** execute `supabase/fintrack.sql` e depois `supabase/fintrack-02-fatura.sql`,
   uma única vez cada.
2. **Project Settings → Data API → Exposed schemas:** acrescente `fintrack`, sem remover os
   schemas que já estão na lista.
3. **Authentication → URL Configuration → Redirect URLs:** acrescente
   `https://jaooads.github.io/fintrack/**` e `http://localhost:5173/**`. Não altere a
   **Site URL** se ela for usada por outro sistema.
4. **Authentication → Emails → SMTP Settings:** configure um SMTP próprio. O envio padrão do
   Supabase serve só para testes e recusa endereços de fora da equipe do projeto, então os
   demais usuários não receberiam os links de confirmação e de redefinição.

## Publicando no GitHub Pages

1. **Settings → Pages → Source:** escolha **GitHub Actions**. Em repositório privado, o Pages
   exige um plano pago do GitHub.
2. **Settings → Secrets and variables → Actions → Variables:** crie `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Envie para a branch `main`. O workflow `.github/workflows/deploy.yml` testa, compila e
   publica em `https://jaooads.github.io/fintrack/`.

A chave _publishable_ (ou _anon_) é pública por natureza. Nunca use a _secret_ ou
_service_role_: ela ignora o RLS de todos os sistemas do projeto. A compilação recusa essas
chaves.

## Executando localmente

Requer Node.js 24 e npm 11 ou superior.

```powershell
npm install
Copy-Item frontend/.env.example frontend/.env.local
npm run dev
```

Preencha `frontend/.env.local` antes de iniciar. O app abre em `http://localhost:5173`.

## Scripts

```bash
npm run dev
npm run build
npm run typecheck
npm run lint
npm run format:check
npm test
```

Os testes executam os scripts de `supabase/` em um PostgreSQL embutido (PGlite), sem acessar o
Supabase real.

Valores monetários são persistidos como centavos inteiros. A data de um lançamento é uma
data financeira no formato `AAAA-MM-DD`, separada dos timestamps técnicos de criação e
atualização.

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

A projeção é calculada no navegador e não cria registros futuros no banco. Ela aceita um mês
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

Para testar na
interface: **Parcelamentos → Novo parcelamento → Ver parcelas → Marcar paga → Reabrir**.
Confira a alteração correspondente em **Lançamentos** e no resumo do mês atual.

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

Para conferir: **Planejamento → Novo item mensal**, cadastre uma despesa fixa no dia 31 com
início em 01/01/2026 e consulte fevereiro e março de 2026. Os vencimentos serão 28/02 e
31/03. Em **Gerenciar itens mensais**, pause o item e confirme que ele sai do mês.

## Estrutura

```text
fintrack/
├── frontend/   # site publicado no GitHub Pages
├── supabase/   # schema, RLS e funções SQL
├── backend/    # versão anterior (Express e SQLite), não utilizada pelo site
└── README.md
```
