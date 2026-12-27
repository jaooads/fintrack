# Migrations

As migrations do TypeORM são mantidas aqui em ordem cronológica. A primeira migration cria
as tabelas de usuário, contas de autenticação e sessões. A segunda adiciona categorias e
transações financeiras, com chaves estrangeiras, restrições e índices por usuário e data.

A terceira cria compras parceladas e suas parcelas. Ela também adiciona uma referência
opcional e única de parcela aos lançamentos, preservando os registros anteriores. Esse
vínculo garante que uma parcela possua apenas uma despesa de pagamento. As chaves
estrangeiras impedem excluir categorias em uso ou parcelas com pagamentos vinculados.

O `down` da terceira migration preserva as despesas já existentes como lançamentos comuns
e remove os cronogramas. Portanto, uma reversão perde o histórico de parcelas e deve ser
planejada antes de ser executada em um ambiente com dados reais.

A quarta migration adiciona `recurring_transactions`, com vigência, dia do mês, tipo,
valor em centavos, ativação e opção de projeção. Ela não cria ocorrências futuras nem
modifica lançamentos existentes. Seu `down` remove somente as regras de recorrência.

A quinta migration adiciona a forma de pagamento da compra parcelada. Registros existentes
ficam como `DIRECT`, preservando o comportamento anterior. Compras em `CREDIT_CARD` são
acompanhadas pelas parcelas, mas têm sua despesa contabilizada pelo lançamento da fatura.

O projeto usa `synchronize: false` para que toda alteração de schema seja explícita e
versionada.
