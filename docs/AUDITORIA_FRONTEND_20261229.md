# Auditoria do portal, 29/12/2026

## Escopo
35 páginas públicas e ferramentas vinculadas ao portal receberam navegação comum. Áreas de produto independentes (Empresa 360, Bolsa 360, aplicativo PWA e autenticação) permanecem com seus próprios cabeçalhos. Controles operacionais dos simuladores e de comunidade foram preservados.

## Correções
- Cabeçalho, logo e ordenação de links compartilhados; menu responsivo sem sobreposição, rótulos acessíveis, Escape, estado ativo e atalho ao conteúdo.
- Navegação para atualizações e ferramentas com atalhos internos; entradas duplicadas e avisos históricos revistos.
- Radar, notícias, mitos, calendário e textos de implantação atualizados com fontes oficiais. Mantido histórico das decisões e atos.
- Janeiro e fevereiro excluídos das competências simuladas de desembolso de CBS/IBS. Prazos restantes explicitados como referência provisória do Ato nº 15 até confirmação da adequação.
- Modelos anuais e regimes experimentais conservam seus motores de cálculo; avisos explicitam que os cenários não apuram automaticamente os dois meses do regime anterior. Revisão de motores e testes de regressão tributária são necessários antes de uso fiscal anual.

## Validação
Verificação estática de unicidade do cabeçalho, alvo de salto ao conteúdo, destinos de navegação no repositório e sintaxe do JS. Em ambiente local, Chromium não iniciou por ausência do executável real; testes visuais em desktop no navegador de produção realizados com sucesso na página inicial e em Ferramentas. Submenu Mais abriu corretamente, link Ferramentas navegou ao destino e o simulador de caixa retornou os resultados esperados para os valores fictícios padrão. A inspeção visual em viewport móvel não pôde ser concluída neste ambiente, embora o CSS responsivo e a interação de menu tenham sido implementados. Dados de acesso, autenticação e armazenamento não foram alterados.
