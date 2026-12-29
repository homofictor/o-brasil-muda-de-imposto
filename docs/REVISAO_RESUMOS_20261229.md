# Revisão dos resumos de notícias, 29/12/2026

## Diagnóstico
A API retornava 24 matérias, das quais somente três possuíam resumo. A busca Google News RSS fornecia principalmente o título repetido na descrição. O leitor rejeitava corretamente essas descrições insuficientes, mas ainda exibia o card com promessa de resumo.

## Correção
Adaptada a abordagem do radar da ANALIZI (repositório investbr360), combinando os RSS oficiais dos veículos (incluindo InfoMoney e Money Times), URLs diretos, metadados públicos na página original quando disponíveis, filtragem, deduplicação e seleção editorial. A seleção automatizada expõe somente uma descrição/um pequeno trecho factual da publicação identificada, sem inventar fatos nem reproduzir uma reportagem inteira. A curadoria manual acrescenta 15 sínteses próprias verificadas e links diretos ao arquivo já existente. A ausência de material suficiente exclui a manchete do feed de resumos, em vez de apresentar um texto vazio ou genérico. As requisições ao servidor de conteúdo são limitadas, com domínios HTTPS fixos, redirecionamentos validados, tempo máximo e tamanho máximo; sem tentativa de contornar paywalls.

Os mesmos resumos estão nos destaques da página inicial e de atualizações, lista de notícias, leitor interno e aplicativo. O leitor distingue síntese editorial e descrição da publicação, com atribuição, data e acesso à fonte. O cache do aplicativo foi atualizado. Se a API estiver temporariamente indisponível, o leitor recorre a matérias de curadoria identificadas e datadas.

## Validação
Testes automatizados de rejeição de conteúdo vazio/manchete duplicada/legenda, limite de trecho de fonte, validação de URL, metadados, deduplicação e API com feeds simulados.

O carregador compartilha uma única consulta por página, usa limites de tempo e inclui uma reserva editorial datada no próprio arquivo JavaScript para manter os resumos mesmo se tanto a API quanto o arquivo de dados falharem. O teste de contingência simula as duas falhas.
