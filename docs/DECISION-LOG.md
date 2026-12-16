# Log de decisões

## 2026-11-02 — Fase 1

### Adaptador demo somente em memória

O adaptador da Fase 1 entrega fixtures versionadas e alterações locais por tela. Recarregar restaura o estado. A interface exibe um aviso persistente e não chama esse comportamento de autenticação, segurança ou persistência. O contrato `RankaRepository` preserva `expectedRevision` e `idempotencyKey` para a futura implementação de infraestrutura.

### Componentes próprios sobre os tokens documentados

Foi usado Tailwind como fundação de build, com componentes locais e CSS semântico para reproduzir fielmente o design system. Não foi adicionada uma biblioteca de componentes pronta porque a Fase 1 exige poucos padrões, e a dependência extra não traria benefício proporcional. Os componentes mantêm contratos simples e podem receber primitivas shadcn/Radix quando diálogos e formulários exigirem comportamento mais complexo.

### Fontes locais via Fontsource

Barlow e Barlow Condensed são empacotadas localmente. Isso evita depender do Google Fonts em execução e respeita a direção visual já definida.

### Cronômetro apenas visual

O placar demonstra criação e cancelamento de eventos, mas o relógio é deliberadamente local e rotulado como demo. Não foi antecipado o cronômetro autoritativo da Fase 2.

### Ferramentas e dependências

Versões foram consultadas no registro no início da implementação. O npm 10.8.2 do ambiente falhou ao montar a árvore de dependências; a instalação reproduzível foi concluída executando npm 11.6.2 via `npx`, sem alterar ferramentas globais.

## 2026-11-02 — Fase 1.5

### Auth SSR e chave pública

Foi adotado `@supabase/ssr` com cookies, `proxy.ts` do Next.js 16 e validação de identidade por `getClaims()`. O cliente usa apenas URL e publishable key públicas. Nenhuma secret key ou `service_role` integra o código.

### Node.js 20 compatível

`@supabase/supabase-js` 2.118 exige Node.js 22. Como o ambiente e o README suportam Node.js 20, foram fixadas versões compatíveis: `@supabase/supabase-js` 2.90.1 e `@supabase/ssr` 0.8.0.

### Escritas críticas via RPC

Onboarding e chegada são funções transacionais `security definer` com `search_path` vazio, validação explícita de autorização e privilégios mínimos. A chegada bloqueia a sessão, confere `expectedRevision`, aplica idempotency key e atribui `arrival_index` no banco.

### Demo opt-in

O adaptador demonstrativo permanece somente para desenvolvimento com `NEXT_PUBLIC_ENABLE_DEMO=true`. Rotas conectadas não exibem estatísticas, placares ou contribuições fictícias; áreas futuras mostram estado explícito de indisponibilidade.

### Teste local do banco

O ambiente atual não possui Docker, portanto o pgTAP de isolamento foi escrito mas não executado localmente. A cobertura equivalente foi executada remotamente em uma transação com `rollback`, sem persistir os dados de teste.

### Aplicação remota e histórico de migrações

As migrações `20261102000100` e `20261102000200` da Fase 1.5 foram aplicadas pelo SQL Editor na sessão autenticada do responsável. O projeto ainda não possuía `supabase_migrations.schema_migrations`, portanto não foi criado nem alterado manualmente o histórico interno da CLI. Antes de usar `supabase db push` nesse projeto, ambas as versões devem ser marcadas como aplicadas pelo fluxo oficial de `supabase migration repair`.

### Hardening da função automática de RLS

O Security Advisor identificou que a função de plataforma `public.rls_auto_enable()` podia ser executada diretamente por `public`, `anon` e `authenticated`. Foi adicionada a migração `20261102000200_harden_platform_helpers.sql`, que revoga esses privilégios sem desativar o event trigger. Após a aplicação, somente `postgres` e `service_role` mantêm execução e os dois avisos correspondentes desapareceram.

Os três avisos restantes do Security Advisor são aceitos nesta fase: `create_ranka_workspace`, `create_player_with_aliases` e `check_in_player` são a API transacional intencional para organizadores autenticados. Todas usam `security definer` com `search_path` vazio, grants explícitos e validação de identidade/permissão dentro da função.

### Validação remota de isolamento

Como o Docker local está indisponível, foi executado no projeto remoto um teste equivalente dentro de uma transação: duas organizações e identidades distintas foram criadas, o proprietário enxergou apenas seu tenant, leitura/escrita cruzadas e acesso anônimo foram bloqueados, e o teste terminou com `rollback`. Nenhum dado demonstrativo persistiu no projeto.

## 2026-11-03 — Fase 2

### Banco como fonte autoritativa da operação

Formação, substituições, escala de apoio, relógio, eventos, correções, desempate, rotação e contribuições são comandos transacionais `security definer` com `search_path` vazio, autorização interna, idempotency key e compare-and-swap por `revision`. As tabelas operacionais só concedem `select` ao papel autenticado; mutações passam pelas RPCs.

### Relógio sem ticks persistidos

O banco persiste `started_at_server` e `elapsed_ms_before_start`. A UI calcula apenas a apresentação usando a diferença entre relógio sincronizado e início autoritativo. Pausa, retomada, reset, encerramento do tempo normal e prorrogação são transições auditadas; navegar entre telas não altera o relógio.

### Eventos como fonte do placar

O placar é derivado de eventos ativos. Correção faz soft void com motivo e operador, sem apagar histórico. Pênalti defendido conta uma defesa e uma cobrança não convertida em uma única ocorrência; a mesma idempotency key não cria um segundo gol.

### Realtime privado como sinal de invalidação

Foi adotado Broadcast privado no tópico `session:<uuid>`, conforme a documentação vigente do Supabase. A política em `realtime.messages` autoriza somente membros que podem operar a sessão. O payload não vira fonte de verdade: ao receber INSERT/UPDATE/DELETE, o cliente refaz o snapshot autorizado, inclusive após reconexão.

### Deduplicação confirmada, sem auto-merge

Nome, apelido e aliases normalizados geram alerta de possível duplicata. O banco bloqueia a criação até o organizador confirmar que se trata de outra pessoa. Perfis nunca são mesclados automaticamente.

### Regra de encerramento revisável

Tempo, total de gols e diferença são configuráveis. Ao atingir meta de placar a interface pede revisão do último evento antes do encerramento manual, evitando rodar times durante uma correção. Saída dupla só é aceita quando existem dois times completos na espera.

### Aplicação remota e validação final

As versões `20261102000100` e `20261102000200`, aplicadas originalmente pelo SQL Editor, foram registradas no histórico remoto pelo fluxo oficial `supabase migration repair`. Em seguida, `20261103000100_phase2_live_operations.sql` foi aplicada com `supabase db push`. O histórico local e remoto ficou alinhado nas três versões.

O teste `phase2_operations_test.sql` passou a carregar pgTAP dentro da própria transação quando a extensão não estiver instalada. A execução remota aprovou 19/19 asserções e terminou com `rollback`; nenhuma identidade ou dado de teste persistiu. `supabase db lint --remote` não encontrou erros de esquema.

O ranka existente foi preservado e validado sem recriação: há um proprietário ativo da organização, o mesmo membro é proprietário do ranka e existe uma sessão inicial em `check_in`. O nome exibido no projeto Supabase é apenas metadado do projeto e não foi alterado.

O Security Advisor mantém avisos para RPCs `security definer` executáveis por `authenticated`; isso é intencional para os comandos transacionais expostos, que usam autorização interna, `search_path` controlado, idempotência e revisão otimista. A proteção de senhas vazadas permanece como ajuste operacional do Auth, fora do escopo da migração da Fase 2.

## 2026-11-03 — Fase 3

### Projeção pública única e minimizada

O portal não recebe `select` em tabelas privadas. `get_public_ranka_snapshot` valida visibilidade ou concessão temporária e monta JSON com campos esportivos explícitos. Contribuições, contatos, logs administrativos, chaves, hashes e IDs de identidade ficam fora do contrato. Jogadores começam com `public_visible = false`; somente opt-in do organizador libera um nome esportivo.

### Link e PIN como barreiras leves

Links não listados usam 256 bits aleatórios e persistem apenas SHA-256. PINs usam bcrypt e só funcionam junto do link longo no modo protegido. Cinco falhas em 15 minutos bloqueiam temporariamente o mesmo fingerprint/recurso. A concessão é um bearer aleatório em cookie `httpOnly`, `SameSite=Lax`, com duas horas de duração e hash no banco. A interface informa que isso não prova identidade nem impede repasse.

### Cache e Realtime sem dados privados

O trigger público usa `realtime.send` em canal público e envia somente uma versão temporal para solicitar refetch; nenhuma linha de banco acompanha o Broadcast. O cliente também atualiza a cada 15 segundos, ao recuperar rede e ao voltar para a aba. Respostas `/r/*` são `private, no-store`. O service worker guarda somente assets estáticos e a página offline, nunca HTML do portal ou painel autenticado.

### Estatísticas derivadas

Rankings consideram apenas partidas concluídas, eventos ativos e jogadores com nome público autorizado. Gol sem autor continua no placar, mas não cria artilharia; gol contra não credita gol normal. Períodos usam a data da sessão e a zona do ranka: último concluído, mês-calendário, temporada e dia específico. Correções são refletidas no próximo snapshot.

### Migrações incrementais e validação

`20261103000200` criou o portal; `20261103000300` corrigiu uma ambiguidade detectada pelo teste de rate limit; `20261103000400` ajustou a volatilidade declarada do snapshot. A suíte remota aprovou 19/19 casos com rollback. O lint remoto terminou sem erros ou avisos de esquema.

## 2026-11-03 — Fase 4

### Minuta não gera aceite

Os textos em `/legal/*` são editoriais, versionados e exibem aviso de revisão. A tabela de documentos exige revisor, data de revisão e vigência para o estado `published`. Somente documentos publicados podem aparecer como aceite obrigatório; assim, uma minuta técnica não vira contrato por acidente.

### Superadmin separado e reforçado

O papel global não deriva de proprietário de organização e não pode ser concedido pelo frontend. O bootstrap é uma ação do administrador do banco. Mesmo ativo, o usuário precisa de sessão Supabase `aal2` por TOTP. O dashboard retorna contagens, métricas e incidentes agregados, e cada leitura privilegiada grava ator, motivo e resultado.

### Telemetria mínima sem dados pessoais

As amostras guardam somente chave de rota, duração, status e horário. O snapshot público é medido dentro do banco. Gol e relógio registram o resultado em uma segunda RPC autenticada para que falhas da transação original não apaguem a própria métrica. Nenhuma amostra inclui tenant, jogador, placar, contribuição, token ou payload da operação.

### Alertas internos antes de integração externa

p95 acima de 1 segundo exige pelo menos 50 amostras em duas janelas consecutivas de 5 minutos; acima de 2 segundos é crítico. 5xx acima de 1% abre incidente. O banco deduplica alertas recentes e o painel permite resolução auditada. E-mail/webhook não foi inventado sem canal autorizado.

### Carga recusada em produção

O único alvo Rankaê conhecido pela CLI está marcado como produção. Além disso, a role atual passou a receber 403 e o projeto não aparece entre os projetos acessíveis. Por isso não se usou outro projeto, não se executou 100/1000 VUs e não se alegou capacidade. Os scripts exigem `TARGET_ENV=staging`; 1000 VUs também exige `ACK_COSTS=approved`.

### Aplicação remota pelo SQL Editor e reconciliação

Após o usuário habilitar explicitamente o controle do Chrome, a migração versionada foi carregada diretamente do commit publicado e aplicada no SQL Editor autenticado do projeto correto. Como a CLI permaneceu sem privilégio, o histórico `supabase_migrations.schema_migrations` foi reconciliado no mesmo projeto com a versão, o nome e o SQL integral aplicado. A consulta final confirmou `20261103000500`, health `ok` e os módulos legal/privacidade. O pgTAP remoto aprovou 20/20 dentro de transação com rollback.

## 2026-11-03 — Identidade visual oficial

Os arquivos fornecidos em `logomarca/` passaram a ser a fonte da marca no produto. O ícone transparente e a escrita oficial substituem a marca textual nos cabeçalhos autenticados e públicos; a composição completa aparece na apresentação pública. O ícone com fundo branco atende favicon e instalação PWA, enquanto a composição PNG é usada nas prévias sociais. Os nomes publicados em `public/` não têm espaços ou acentos para manter URLs estáveis.

## 2026-11-03 — Recuperação do workspace real e páginas de estado

O 404 ao abrir um ranka autorizado não era ausência de dados: o PostgREST retornava `PGRST201` porque `players` e `player_aliases` têm duas chaves estrangeiras válidas e o embed não indicava a relação. A consulta agora seleciona explicitamente `player_aliases_player_id_fkey`. Somente ausência real ou falta de autorização vira 404; falhas operacionais seguem para uma página recuperável, sem expor detalhes do banco. Uma página 404 própria, coerente com a marca, oferece retorno aos rankas e à página inicial.

## 2026-11-03 — Publicação e ciclo de acesso do organizador

O domínio canônico da primeira publicação é `https://rankae.vercel.app`. O GitHub permanece como fonte e a Vercel publica a branch principal; não existe aplicação Heroku configurada no repositório. Cadastro exige confirmação por e-mail quando o Auth assim estiver configurado. O callback aceita somente destinos internos conhecidos, reporta confirmação inválida e também conclui recuperação de senha. A solicitação de recuperação usa resposta não enumerável e a nova senha exige sessão verificada e mínimo de oito caracteres.

## 2026-11-03 — experiência de quadra após validação em produção
- A navegação operacional passa a usar menu lateral recolhido por padrão, aberto pelo botão hambúrguer; a barra inferior continua como atalho no celular.
- A chegada concentra cadastro e presença em uma única ação: somente nome e posição, com linha como padrão. O perfil continua pertencendo à organização, mas não exige tela separada durante a pelada.
- Cada proprietário pode manter no máximo três rankas. O limite é validado no servidor e reforçado por trigger desde a aplicação da migração `20261103000600` em produção.
- “Iniciar ranka” abre a chegada e cria/reutiliza a sessão da data. A compatibilidade com o banco anterior permanece para instalações desatualizadas.
- Limites de jogadores de linha e goleiros entram no snapshot da sessão, com defaults de 24 e 3. A contribuição aceita valor fixo em reais ou divisão do custo total pelos presentes.
- “Expo Glass Effect” permanece uma direção visual web: `backdrop-filter`, transparência seletiva e animações de mola com alternativas para redução de movimento/transparência; nenhuma dependência Expo foi adicionada.
- Textos de infraestrutura (Supabase, RLS, revisão, persistência e ambiente) foram removidos das telas comuns e continuam apenas na implementação e no painel técnico de superadmin.

## 2026-11-03 — chegada instantânea e importação em massa

### Resposta imediata sem transformar cache em fonte de verdade

A chegada passa a atualizar a interface de forma otimista. As mutações são enfileiradas no cliente e enviadas com a revisão mais recente, preservando a ordem dos toques e evitando recarregar toda a rota após cada nome. O `localStorage` guarda somente estado recente da tela e rascunho da importação, segmentados por ranka e sessão; autorização, limites, ordem definitiva e dados compartilhados continuam validados no servidor.

### Lista textual simples e previsível

O parser puro aceita uma pessoa por linha, remove apenas prefixos conhecidos e preserva a ordem: `GK-`, `GOL-` e `GOLEIRO-` indicam goleiro; números como `1-` indicam linha. Nomes repetidos na mesma colagem são ignorados e informados antes da confirmação. Não existe leitura de WhatsApp nem importação automática.

### Ordem e correções auditáveis

Mover uma pessoa altera posições contíguas dentro da sessão por uma RPC transacional. Editar o nome altera o perfil da organização após checagem de duplicidade. As duas operações exigem permissão de organizador, revisão otimista e idempotency key, e registram auditoria. O botão de início forma times sequenciais quando necessário, prepara a partida e inicia o relógio autoritativo.

### Aplicação remota

A migração `20261103000700_arrival_speed_tools.sql` foi aplicada ao projeto de produção pela CLI autenticada. O histórico local/remoto ficou alinhado. O lint remoto não encontrou erro novo; permanece somente o aviso anterior de variável não lida em `accept_legal_document`, fora deste ajuste.

### Goleiros fora da fila de linha

Goleiros aparecem sempre em um bloco próprio no topo e recebem a identificação `GK`, sem consumir a numeração `01–24` da fila de jogadores de linha. A reordenação visual é restrita ao próprio grupo, pois a prioridade operacional de goleiros não é a mesma regra de formação sequencial dos times de linha. A operação transacional já publicada continua persistindo a posição absoluta e preserva a ordem relativa do outro grupo.

## 2026-11-03 — pré-jogo explícito e operação imediata

### Iniciar não significa disparar o relógio

O botão fixo da chegada forma os times e abre a revisão. Depois da conferência, o organizador prepara a partida em estado `ready`; somente **Iniciar cronômetro** faz a transição para `live`. Isso preserva a máquina de estados documentada e evita perder segundos enquanto goleiros e gandulas ainda são definidos.

### Relógio otimista com autoridade no servidor

Iniciar, pausar, retomar, reiniciar e encerrar atualizam a apresentação imediatamente. O comando continua sendo enviado com idempotency key e revisão otimista; a resposta autoritativa substitui o estado visual na navegação. Um snapshot local isolado por partida auxilia a continuidade visual, mas nunca concede permissão nem substitui o relógio persistido.

### Defaults validados em campo

Novos rankas e sessões usam 7 minutos de tempo normal, 3 de prorrogação e, persistindo o empate, ímpar ou par como primeira opção. Sessões antigas ainda no default técnico de 10 minutos são migradas somente quando não existe auditoria de alteração manual das regras. Configurações escolhidas pelo organizador são preservadas.

### Portal público histórico

O portal do espectador deixa de abrir Broadcast, polling e cronômetro. Ele apresenta resultados concluídos e estatísticas por período. A operação ao vivo permanece somente no painel autenticado do organizador, reduzindo consultas recorrentes sem enfraquecer a integridade dos eventos.

### Escala e eventos

Seletores de goleiro mostram apenas goleiros presentes; gandulas mostram somente jogadores de linha em espera. A partida mantém elencos compactos sempre visíveis, com contadores de gol e assistência derivados dos eventos ativos. Marcos podem ser criados em um toque, rotulados e editados com histórico; cartões são registrados como marcos estruturados com jogador, cor e minutos fora. Jogadores podem ser classificados como fixos ou visitantes por RPC auditada.

## 2026-11-03 — hub único e operação de quadra

Chegada, formação de times e partida passam a ser etapas do mesmo hub `Jogo`, mantendo rotas antigas apenas por compatibilidade. A escala de apoio sugere e salva automaticamente os goleiros e os dois primeiros jogadores do próximo time como gandulas; qualquer seletor pode ser trocado diretamente. A barra persistente da partida usa o horário autoritativo já carregado e não depende de novas consultas por segundo.

Por decisão explícita do proprietário, um portal habilitado exibe automaticamente o nome esportivo de todos os jogadores ativos, removendo a confirmação individual repetitiva. Pedidos de privacidade continuam capazes de ocultar ou anonimizar registros pelos fluxos administrativos existentes.

## 2026-11-03 — integridade do cronômetro e encerramento do dia

O relógio deixa de depender da revisão carregada ao abrir a página. Cada comando envia a revisão mais recente mantida no cliente, recebe de volta o snapshot autoritativo do PostgreSQL e reconcilia estado, horário inicial, tempo acumulado e revisão sem redirecionar a página. Em conflito de revisão, o servidor lê o estado atual e repete somente uma transição ainda necessária. Pausar congela o tempo calculado pelo relógio do banco; testes cobrem explicitamente a ausência de salto após 3min17s.

Ao finalizar uma partida, a rotação transacional já cria a próxima em estado de pré-jogo. A ação fica em uma barra destacada logo após o placar. Quando a última partida estiver apenas preparada e nenhuma estiver em andamento, o organizador pode encerrar o ranka do dia; a partida vazia é cancelada, a sessão é concluída e os resultados preservados abrem em Estatísticas.

## 2026-11-03 — navegação compacta e ajuste manual dos times

O aviso global da partida aparece somente fora da tela do jogo e identifica os dois times pelas etiquetas coloridas T1/T2, placar e relógio. O hub de etapas permanece no topo do conteúdo, mas deixa de acompanhar a rolagem. A ação de finalizar e abrir o próximo jogo antecede o placar e passa a acompanhar apenas o trecho operacional necessário.

A formação permite trocar dois jogadores de times diferentes por toque ou arraste, com resposta otimista no aparelho. A confirmação usa RPC transacional, permissão de organizador, idempotência, revisão otimista e auditoria; em conflito a interface desfaz a alteração. Para preservar escala e eventos, a troca é aceita somente antes de uma partida ser preparada.

## 2026-11-03 — fila justa e números de time imutáveis

T1, T2, T3... passam a identificar uma única passagem do grupo pela fila. Ao sair de campo, o time original é arquivado para preservar resultados e o mesmo conjunto de jogadores volta ao fim com um novo número, podendo ser ajustado antes de jogar novamente. A fila nunca antecipa um time recomposto: T4 joga antes de T5.

A formação padrão sorteia apenas os 12 primeiros jogadores entre T1 e T2. T3 em diante são blocos estritos da chegada, evitando que o 24º colocado ultrapasse o 13º. O sorteio completo permanece substituível por formação sequencial explícita na tela.

## 2026-11-03 — ciclo explícito do ranka do dia

A sessão passa a expor data e estado na aplicação. Uma sessão concluída não oferece mais continuação de jogo; preserva partidas e abre o resumo daquele dia. O próximo encontro é criado com a data local de São Paulo.

Antes do cronômetro, times podem ser reorganizados inclusive depois de preparar o pré-jogo. Durante a partida, tocar em um jogador permite trocá-lo por alguém da espera ou marcá-lo como ausente pelo restante do dia. A operação atualiza presença, squads, escala temporal da partida, substituição e auditoria de forma transacional.

Quando uma saída definitiva usa alguém de um time da espera, a recomposição avança em cascata pela fila: o primeiro jogador do time seguinte completa o déficit anterior, sucessivamente, deixando eventual vaga apenas no último time. A regra pura é testada separadamente antes da integração SQL.

## 2026-11-03 — resposta imediata e sincronização entre organizadores

O canal privado `session:<uuid>` passa a acompanhar a área autenticada durante toda a sessão aberta. Broadcasts confirmados invalidam a projeção do servidor com debounce, sem exibir um estado permanente de conexão e sem tornar o Realtime fonte de verdade.

O placar recebe a projeção do gol no mesmo toque. A mesma idempotency key acompanha a primeira tentativa e uma única reconciliação de revisão concorrente; uma rejeição desfaz o ponto local. Contribuições usam a mesma estratégia de projeção e rollback. Cartões, marcos, pênaltis, preparação e rotação deixam de usar redirecionamentos completos, mantendo validação, auditoria e versionamento no servidor.

A observabilidade passa a medir também formação, preparação, rotação, contribuições e encerramento. Nenhum payload pessoal é incluído nas amostras. As migrations `015` e `016` permanecem apenas preparadas por decisão do proprietário e devem ser aplicadas em ordem antes de publicar este lote.

## 2026-11-03 — validação local sem usar produção como staging

Playwright passa a validar a aplicação local em Chromium desktop e viewport móvel. O adaptador demo é ativado somente no servidor de desenvolvimento iniciado pela suíte. O cenário autenticado é somente leitura e permanece ignorado sem credenciais fictícias de staging; credenciais pessoais e dados de produção não são aceitos como substitutos para um ambiente de teste.

As suítes pgTAP foram ampliadas para as migrations `015/016`. Depois de concedido acesso à conta já persistida na CLI, as duas migrations foram aplicadas em ordem no projeto Rankaê. A validação SQL remota aprovou operação/concorrência em 24/24 e confiança/observabilidade em 22/22, sempre dentro de transações com rollback. Teste físico, carga, restauração, alertas externos, revisão jurídica e bootstrap MFA continuam gates humanos/externos explícitos, não simulações de sucesso.

## 2026-11-03 — oferta comercial manual e limites por conta

A landing page passa a apresentar o produto, o plano de lançamento e um teste acompanhado. A contratação continua manual pelo WhatsApp; não há cobrança, renovação ou ativação automática nesta entrega. O vídeo de fundo é decorativo, leve, carregado como mídia e removido quando o visitante prefere menos movimento.

O plano público é uma projeção segura editável apenas pelo superadministrador com sessão MFA AAL2. Novos proprietários recebem um ranka; rankas adicionais exigem ampliação manual do direito da conta. Para preservar o combinado anterior, o único proprietário já existente recebe limite três. Como o ambiente possuía um único proprietário e nenhum administrador global, a migration promove esse proprietário como primeiro superadministrador, mantendo a exigência de MFA e a auditoria de alterações.

A migration `20261103001700` foi aplicada no SQL Editor do projeto de produção e registrada no histórico `supabase_migrations.schema_migrations`. A consulta de verificação retornou versão `017`, plano 2990/1500 centavos, teste de 30 dias, um superadministrador ativo e limite três para o proprietário existente. O health check publicado também retornou `ok` com a versão `017`. A CLI da conta conectada respondeu 403 para escrita; a aplicação foi feita pela sessão autorizada do painel.

## 2026-11-04 — ajustes da apresentação pública

A oferta pública deixa de fixar a duração do teste na comunicação visual e na mensagem de contato; a duração continua configurável internamente no plano. A seleção de texto usa verde da identidade. Dois takes licenciados do Pexels se alternam com dissolvência; o segundo só começa a carregar após o primeiro ficar pronto. Preferência por movimento reduzido e economia de dados impedem a reprodução automática.

Os takes da abertura mostram partidas de rua com vários jogadores. O segundo vídeo começa a carregar assim que o primeiro toca, e a dissolvência só ocorre com pelo menos 2,5 segundos do próximo take em buffer. Se ainda não estiver pronto, o take atual continua em loop; nenhum frame parado é apresentado como transição.

O take original do chute de longe também integra a sequência como terceiro vídeo. Ele começa aos 3,2 segundos para mostrar logo a cobrança, mantendo os dois takes coletivos. Cada próximo vídeo é carregado durante o take atual; a sequência volta ao início após o gol.

## 2026-11-04 — vídeos enviados e nova abertura

A capa usa o chute de longe e três takes enviados pelo proprietário (dois de society e um aéreo), sem as cenas anteriores na terra. O vídeo aéreo foi reduzido de 4K para 720p, sem áudio, para 1,24 MB. A cena gerada dos cinco amigos olhando o celular fica como fundo da seção de funcionamento. O placar saiu da capa e entrou na simulação do celular da seção de recursos. Os títulos adotam Teko em caixa alta, opção prevista no design system; o texto corrido permanece em Barlow.

## 2026-11-04 — comunicação pública e prévia da partida

A comunicação da landing, login, manifesto e metadados de compartilhamento usa “futebol” e “jogo” no lugar de “pelada”; “ranka” permanece como nome do encontro no produto. A prévia ilustrativa do celular mostra goleiro e seis jogadores de linha por lado, com autoria dos três gols. A barra pública e os dois botões da capa recebem vidro translúcido com destaque nas bordas, preservando contraste e fallback sem transparência. Controles dentro do celular permanecem sólidos.

O ajuste móvel dá 16 px de margem lateral à barra mesmo em 320 px de largura, com tom cinza translúcido. Os botões de teste usam vidro verde mais escuro e texto branco para manter leitura; o card do plano recebe vidro claro mais opaco. No mockup, a posição do goleiro aparece como GK e o rótulo visível de exemplo foi removido, preservando a descrição acessível de prévia ilustrativa.

O verde claro original dos botões foi restaurado, mantendo o texto branco solicitado e uma sombra curta para leitura. A barra superior ganhou um vidro mais claro e borda menos aparente. Uma regra de estilo compartilhada havia sobrescrito seu posicionamento fixo; a barra voltou a permanecer no topo durante a rolagem, com verificação automatizada em desktop e mobile.

## 2026-11-04 — encontros recorrentes e acompanhamento

O ranka permanece recorrente; cada encontro fica em `sessions` com data e número próprio. O organizador pode encerrar o encontro quando não há partida em andamento, consultar chegada, times, partidas, eventos e contribuições no histórico paginado e iniciar outro encontro mesmo na mesma data. O último encontro é carregado por data e criação, sem misturar dados de datas anteriores. As migrations `20261104000100` e `20261104000200` foram aplicadas pelo SQL Editor autorizado e verificadas no histórico de migrations.

O acompanhamento de jogadores conta encontros concluídos consecutivos sem presença desde a última participação. Se nenhum encontro foi perdido, o jogador continua em dia, mesmo que a semana tenha avançado. A tela mostra tempo aproximado em semanas ou meses e, ao expandir, meses e semanas corridos mais o número de encontros perdidos. O alerta padrão é após seis meses, configurável de 1 a 24 meses por ranka. Contribuições pendentes são somadas pelos registros de cada encontro; não há cobrança automática.

O histórico consulta apenas a data aberta e lista 20 encontros por página. O painel do Supabase mostrava aviso de CPU alta; o relatório de consultas atribuía a maior parte do tempo acumulado à preparação de contexto de requisições, sem identificar o Rankaê como causa. A redução de consultas nesta entrega se limita à paginação e ao carregamento sob demanda do histórico. O aviso precisa ser acompanhado após a publicação; não há base para declarar o problema de CPU resolvido.

Uma partida ainda aberta impede o encerramento do encontro no servidor para preservar o resultado. Nesse caso, o painel mantém o acesso ao encerramento visível e aponta para a partida. Após concluir a partida, o organizador pode encerrar o ranka do dia; nenhuma partida real foi finalizada durante a validação.

## 2026-11-04 — encerramento da partida e histórico compacto

Encerrar partida passa a ser uma transação própria, com confirmação, versão esperada e chave de idempotência. Ela congela o cronômetro pelo horário do servidor e mantém o jogo concluído visível para correção da autoria dos gols. O botão Próximo jogo chama o rodízio separadamente; o ranka do dia pode ser encerrado sem gerar outra partida. O rodízio só aceita uma partida concluída e impede execução repetida com outra chave.

O limite de dois gols passa a valer para um dos times, preservando a possibilidade de empate. Ao atingir o limite, a interface oferece continuar ou finalizar. O ajuste manual acrescenta minutos à duração limite sem alterar o tempo transcorrido. A regra de dois gols é padrão apenas para novos encontros sem configuração explícita; salvar zero desativa a regra.

O calendário do histórico consulta somente o mês exibido. Elencos arquivados continuam visíveis pelo registro histórico dos integrantes, e cada partida abre sob demanda. A conexão em tempo real fica restrita à tela do jogo, com atualizações agrupadas em 600 ms para reduzir recargas durante a navegação. A migração `20261104000300` foi aplicada no SQL Editor autorizado e registrada no histórico. O alerta de CPU do Supabase permanece em observação; não há medição que comprove sua resolução.

## 2026-11-05 — teaser audiovisual autorizado

Produção autorizada pelo proprietário após planejamento. Corte vertical de 28 segundos com suspense, identidade oficial, voz sintética masculina pt-BR, música e efeitos originais separados. Estrutura isolada em videos/rankae-teaser-lancamento, sem alterações funcionais ou gravações no banco. Componentes reais renderizados com ações locais e dados fictícios rotulados; contexto de partida e ranking composto com estilos do produto, sem alegação de captura autenticada. Versões completa, sem narração, sem música e visual cru. Ferramentas auxiliares fora das dependências da aplicação. Nenhum pagamento ou modificação de produção.

## 2026-11-05 — reformulação do teaser

Referência Navalux analisada para cadência, variação de enquadramento e contraste. Montagem refeita para cerca de 16 segundos com narração em um take, edição de pausas e marcação por palavra. Barra removida; alternância de fundos da marca, ações locais com componentes reais e exportações com faixas separadas. Sem mudanças na aplicação, no banco ou na produção.

## 2026-11-05 — remodelagem V3 do teaser

Nova narração e montagem de 22 segundos, orientadas à sequência de chegada, times e gol. Chamadas por frases, movimentos curtos e suavizados, retirada do slogan comparativo, trilha reduzida e efeitos restritos a duas ações. Arquivos independentes mantidos. Mudanças limitadas ao projeto audiovisual e documentação.

## 2026-11-06 — Fase 5: jogadores, isenções e histórico público/editável

O atalho Jogadores fica visível no topo também em celular. A lista permite filtrar contribuições pendentes, filtrar quem perdeu encontros e ordenar pela data desde a qual cada jogador está ausente. A isenção individual é limitada ao encontro atual; a regra de isenção de goleiros vale para o encontro atual, registra a decisão e cria/atualiza os registros dos presentes, inclusive chegadas posteriores. Isenções anteriores permanecem no histórico.

O portal público recebe um calendário mensal que revela somente datas e contagens de encontros para rankas com acesso público habilitado. O histórico autenticado permite corrigir lado, tipo, minuto e autoria do gol, ou anulá-lo com motivo. O placar segue derivado dos eventos; correções usam transação, revisão otimista, idempotência e trilha de auditoria.

A migration `20261106000100_phase5_public_session_calendar.sql` está preparada localmente. Nenhuma migration foi aplicada a projeto remoto nem houve alteração de produção nesta fase.

## 2026-11-10 — Lote exclusivo de desempenho
- Escopo: reduzir espera de navegação; sem features, mudanças de regra ou novas dependências.
- Arquivos: repositório Supabase, loading do painel/seções e teste de concorrência das leituras.
- Snapshot: ranka e sessão consultados em paralelo sob RLS; jogadores carregados junto dos detalhes da sessão. Caminho com partida passa de quatro para três rodadas dependentes de dados (autenticação fora dessa contagem).
- Loading boundaries permitem feedback durante navegação dinâmica, sem cache compartilhado de dados privados.
- Nenhuma migração criada. Alterações anteriores de fase 5 permanecem separadas deste lote.
- Riscos: latência real depende de rede, região e consultas/RLS; sem benchmark autenticado de produção, não afirmar percentual de ganho.
- Publicação: usuário autorizou GitHub/Supabase para as edições; aplicar somente lotes validados. Consulta ao GitHub falhou por getaddrinfo; CLI Supabase falhou ao gravar telemetria fora do workspace.
- Reprodução: npm run lint; npm run typecheck; npm test; npm run build; npm run test:e2e. Manual: abrir um ranka autorizado, alternar Início/Jogo/Contribuições, verificar carregamento e dados; repetir sem sessão para conferir redirecionamento.
- Validação deste lote: lint e typecheck concluídos sem erros; 45 testes unitários passaram (5 arquivos), incluindo concorrência de consultas e ranka inacessível. A primeira execução do Vitest foi bloqueada por EPERM no temporário; repetição com TEMP/TMP em artifacts/tmp passou. git diff --check passou.
- Build e smoke Playwright foram iniciados, ficaram sem concluir na inicialização/compilação e foram interrompidos; não estão aprovados. Smoke autenticado e medição de latência real continuam pendentes.
- Commit também bloqueado: Permission denied ao criar .git/index.lock. Nenhum commit, push, deploy ou migração remota realizado. Lote local não constitui conclusão da fase de desempenho.

## 2026-11-10 — Formação inicial manual
Escolha explícita de dois times completos a partir dos presentes de linha, ou sorteio/chegada, com coletes iniciais invertíveis. Demais presentes seguem por chegada; não muda numeração histórica. Nova RPC generate_initial_squads mantém autorização, lock, revisão, idempotência e valida elegibilidade/duplicação no banco. Migração 20261110000100 preparada, não aplicada remotamente. Sem cadastro direto nesta tela: nomes são confirmados na Chegada. Validar manualmente Times > Escolher jogadores > coletes > confirmar; conferir T3 e a preparação do jogo. Testes SQL/integrados reais pendentes de acesso ao banco.

## 2026-11-11 — Correção do consumo por retries de conflitos (aplicada ao Supabase)
- Evidência: painel de produção apresentava ~3.600 erros/hora, um por segundo. Log identificou `transition_match_clock` com SQLSTATE 40001 e PostgREST 14.18. O Supabase documenta retries infinitos nessa combinação: https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b.
- Migração 20261111000100 troca somente o código explícito de conflitos de revisão nas funções PL/pgSQL do aplicativo para PT409 (HTTP 409), preservando corpos, ownership, grants, SECURITY DEFINER, search_path, locks e idempotência. Não altera dados de partidas nem remove a checagem de versão. Definições históricas permanecem intactas; a migração corretiva deve rodar após todas as anteriores.
- Aplicada via SQL Editor do projeto vinculado em transação, com lock_timeout 5s e statement_timeout 20s; registrada em supabase_migrations.schema_migrations (versão/nome, como repair). Verificação remota: 24 funções corrigidas, zero guards de revisão com 40001. As duas migrações anteriores ainda não publicadas não foram aplicadas neste atendimento.
- Logs após aplicação: último 40001 às 08:22:20 America/Sao_Paulo; três PT409 às 08:22:21 encerraram tentativas pendentes. Não houve repetição por segundo no intervalo observado seguinte. Indicador de CPU ainda 88%; não foi demonstrado percentual de redução ou melhora de latência.
- Aplicação reconhece PT409 e o código antigo durante rollout, preservando a reconciliação limitada do cronômetro e classificação HTTP 409 na telemetria.
- 53 testes unitários passaram, typecheck passou após corrigir substituição de referência, lint passou. Testes SQL pgTAP adicionados, mas ainda não executados. Build em validação.
- Publicação GitHub ainda bloqueada: conexão de leitura ao origin funcionou, mas .git/index.lock recusou escrita e o pedido de execução ampliada foi rejeitado pela política do ambiente. Nenhum commit/push realizado. Não contornar por outro diretório.
- Reprodução: npm test; npm run typecheck; npm run lint; npm run build -- --webpack. Para Vitest neste ambiente usar TEMP/TMP em artifacts/tmp. Staging: executar supabase/tests/non_retryable_revision_conflicts_test.sql e testar versão desatualizada de uma partida fictícia, esperando 409 imediato sem mutação. Produção: observar novos logs e CPU após atualização das métricas; não disparar carga.

- Resultado final: build de produção com webpack passou; smoke HTTP de /entrar, /offline e manifesto passou. Rota privada sem sessão confirmou redirecionamento em streaming para /entrar (HTTP 200 após loading boundary, com NEXT_REDIRECT); a primeira asserção esperava apenas 307 e foi ajustada à resposta em streaming. Não executada jornada autenticada de escrita em produção.

## 2026-11-13 - Cache de navegação do painel
- O painel antecipa uma aba elegível depois de 750 ms e prioriza a intenção indicada por mouse ou teclado. O `localStorage` guarda somente o identificador da última seção para essa previsão. O pré-carregamento automático é pulado em conexões 2G, offline e com economia de dados.
- Payloads pré-carregados ficam em memória no roteador do Next por até 30 segundos. A aba Jogo mantém leitura sob demanda quando já há partida no snapshot, pois o relógio usa a referência de horário recebida do servidor. A autorização no servidor, a invalidação após gravações e as revisões continuam no fluxo existente.
- O service worker guarda somente arquivos de build e imagens públicas de marca, além do fallback offline. Removidas gravações locais de snapshots de chegada e relógio que não tinham leitores. Consultas independentes de jogadores, alertas e estatísticas passam a rodar em paralelo, reutilizando o cliente Supabase da autorização na mesma requisição.
- Arquivos principais: `next.config.ts`, `public/sw.js`, rota e componentes do painel, `src/server/auth.ts` e `tests/unit/service-worker-cache.test.ts`. Nenhuma migração ou dependência nova. Lint e TypeScript excluem cópias locais de validação já ignoradas pelo Git em `artifacts/`.
- Reproduzir com build de produção, abrir um ranka autorizado, esperar o carregamento da aba prevista e alternar entre as abas com Network aberto. Conferir que o clique na rota já pré-carregada reaproveita o payload, que uma alteração invalida o conteúdo e que abrir uma rota privada sem sessão leva a `/entrar`. A primeira abertura e o retorno depois do prazo do cache dependem da rede.
- Validação: lint, typecheck, `git diff --check` e 55 testes unitários passaram. O build webpack gerou 18 páginas com um worker e um fallback local de `mkdir` após erro EPERM na geração estática do Windows. Smoke HTTP em memória confirmou login, offline, manifesto e redirecionamento sem sessão com `no-store`. A conexão do Chrome ao servidor local foi bloqueada pelo ambiente. Navegação autenticada e latência no celular continuam sem medição. Nenhum deploy efetuado.

## 2026-11-13 - Identidade visual azul elétrico
- A landing passa a usar uma grade e um campo tático em SVG, um mockup demonstrativo feito com as classes do placar e a nova marca em azul, branco e verde neon. Preço, oferta de teste, chamadas e descrição de recursos seguem os dados e links atuais.
- Mantidos os vídeos de fundo no hero e em Como funciona. O navegador pausa os vídeos fora da área visível e deixa o usuário pausar cada seção. As barras fixas e os botões usam Liquid Glass leve, com fallback sólido e respeito à preferência por transparência reduzida.
- Tokens globais aplicam a identidade ao painel, login, portal e PWA. A barra inferior tem ícones com rótulos, e Chegada, Times e Partida destacam Jogo. Os estilos do placar preservam a distinção das equipes. A nova versão do cache estático entrega os arquivos de marca atualizados.
- Arquivos principais: `src/app/marketing.css`, `src/app/globals.css`, `src/app/page.tsx`, componentes de navegação, mockup, vídeo e carregamento, ícones e imagem de compartilhamento. Nenhuma migração ou dependência nova.
- Para revisar localmente, abra a landing em telas de 320 px e desktop, role até Como funciona e teste os botões de pausa. Entre em um ranka de teste e navegue por Jogo, Jogadores, Contribuições, Estatísticas e Regras. Confira também o placar com movimento e transparência reduzidos.
- Validação: lint, typecheck, build webpack com o fallback de diretório do Windows e 55 testes unitários passaram. Chromium verificou a landing em 320, 393, 768 e 1350 px, incluindo preço, ausência de rolagem lateral e Liquid Glass. Em 393 px, verificou a reprodução e a pausa do vídeo local de Como funciona. Smoke HTTP confirmou login, redirecionamento privado, offline e manifesto. O vídeo remoto do hero, a operação autenticada e a velocidade em aparelho físico seguem sem validação. Nenhum deploy.

## 2026-11-13 - Revisão da landing, portal e organização do ranka
- Restaurados os vetores e a imagem social originais. Hero centralizado com vídeos de fundo, grade mais discreta e placar movido para Recursos. Liquid Glass nas barras e botões. Tema escuro opcional pelo menu do ranka.
- Landing tem título e descrição de busca, canonical, Open Graph, dados estruturados com preço vigente, sitemap e robots. Portais abertos têm canonical próprio. Portais restritos e rotas de gestão usam noindex.
- Ranking compartilhado entre painel e portal mostra 10 posições, expansão e cinco critérios. O portal mantém os períodos existentes e carrega escalações e gols de partidas concluídas sob demanda, usando a projeção pública dos nomes. A área de gestão usa autorização do ranka.
- O catálogo aceita nome, apelido e telefone opcional. Contatos ficam em tabela com RLS, sem leitura direta por clientes e com remoção no fluxo de anonimização. O painel leva às pendências filtradas por jogador, com baixa por encontro. A agenda fica em Regras e mostra a próxima data prevista no Início. O início do encontro continua manual.
- Migrações locais: `20261113000100_rankings_and_match_details.sql` e `20261113000200_player_contacts_payments_schedule.sql`. Validar com `supabase test db` em ambiente de teste após aplicar as migrações pendentes na ordem. Abrir Regras e salvar uma agenda semanal e uma alternada. Conferir data no Início. Em Jogadores, criar um perfil e baixar uma pendência fictícia de encontro encerrado. Comparar os detalhes públicos e internos com um perfil oculto no portal. Nenhuma alteração em produção.
- Build webpack, lint, typecheck e 58 testes unitários passaram. Chromium validou a landing em 320, 393, 768 e 1350 px. Smoke HTTP verificou robots, sitemap, dados estruturados e rotas privadas sem sessão. Testes pgTAP e jornada autenticada pendentes de banco de teste.

- Ajuste da landing: o hero começa com vídeo local e pula clipes indisponíveis. As duas seções posicionam o vídeo abaixo da camada de contraste e dos textos. A grade e a camada azul ficaram mais suaves. O selo de teste usa verde neon com texto escuro.

## 2026-11-13 - Administração em /admin
- O atalho do menu de organizador foi removido. A rota antiga devolve 404. A rota direta usa as credenciais existentes e o segundo fator TOTP. Usuários sem papel global recebem 404. Operações administrativas continuam protegidas pelo AAL2 no banco.
- A migração `20261113000300_admin_accounts_and_finance.sql` adiciona testes por conta com validade e limite de criação, além de recebimentos manuais. Quando o teste expira, a cota volta ao limite base. A operação preserva os rankas existentes. O painel reutiliza métricas e incidentes já registrados.
- Após aplicar a migração em ambiente de teste, conferir `get_platform_admin_capability` pela conta proprietária. Se o papel global ainda estiver ausente e o projeto realmente tiver uma única conta, o script `supabase/bootstrap/sole-admin.sql` vincula esse usuário. O script exige exatamente um registro em Auth e deve ser executado antes de enviar convites.
- Para habilitar convites, configurar `SUPABASE_SECRET_KEY` no servidor. Autorizar `/auth/callback` no domínio do ambiente em Auth e configurar o modelo **Invite user** com o link `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite`. O callback valida o convite e abre a página de definição de senha. Validar entrega em staging com e-mail de teste.
- Reproduzir com `npm run lint`, `npm run typecheck`, `npm test`, `npm run build -- --webpack` e `supabase test db`. Em staging, acessar `/admin` com o proprietário, confirmar TOTP, conceder teste para uma conta fictícia, criar rankas até o limite, conferir recebimentos e repetir o acesso com um organizador comum. Nenhuma migração, convite ou deploy foi executado remotamente.
- Validação local: build webpack, lint, typecheck e 58 testes unitários passaram. Smoke HTTP verificou o formulário em `/admin`, ausência de conteúdo privilegiado sem sessão, cache privado e 404 em `/app/admin`. Testes pgTAP e autenticação real dependem de banco de teste e credenciais apropriadas.
## 2026-11-10 — Desempenho de navegação

Leituras independentes do snapshot são realizadas em paralelo, mantendo RLS e sem cache compartilhado. Telas de carregamento apresentam feedback durante navegação. Nenhuma migração é necessária. O ganho real depende da rede e do banco e requer medição autenticada; os testes de carga permanecem restritos a staging autorizado.


## 2026-11-11 — Eliminar retries de conflito de revisão
- PostgREST 14 repetia indefinidamente conflitos de versão do cronômetro sinalizados com SQLSTATE 40001. A migração 20261111000100 devolve HTTP 409 com PT409 sem alterar as validações de concorrência, autorização ou idempotência.
- Aplicada e registrada em produção. Verificação mostrou 24 funções corrigidas e nenhum conflito de revisão ainda sinalizado com 40001. Após cessarem os erros a cada segundo, o relatório do Supabase mostrou CPU de 1,19% na janela das 12h30 às 13h30 (São Paulo).
- O aplicativo reconhece o código antigo e PT409 durante a transição.

## 2026-11-13 - Publicação coordenada Supabase, GitHub e Vercel
- Autorização: continuar a publicação desta pasta, aplicar as cinco migrações pendentes, enviar main e confirmar Vercel. A main remota foi conciliada por merge, preservando correções de desempenho e conflitos de revisão.
- Antes da aplicação, as migrações ainda inéditas 20261106000100 e 20261110000100 passaram a usar PT409 diretamente. Isso evita reintroduzir 40001 quando a correção 20261111000100 já consta no histórico remoto e não será executada novamente.
- Aplicadas com sucesso em produção: 20261106000100, 20261110000100, 20261113000100, 20261113000200 e 20261113000300. Comando: `npx supabase db push --remote --include-all --skip-vault --yes`. Novo dry-run confirmou zero pendências. Nenhum seed ou bootstrap administrativo executado.
- Validação atual: lint, typecheck, build padrão Turbopack e 58 testes unitários aprovados. Playwright: sete cenários passaram inicialmente; os dois da landing passaram na repetição após corrigir a asserção canonical para aceitar URL raiz com ou sem barra final. Três ignorados: dois dependem de credenciais de staging e um é exclusivo de celular. Typecheck foi repetido com sucesso após o build regenerar seus tipos.
- `supabase test db` não executou os testes SQL: banco local indisponível (ECONNREFUSED). Jornadas autenticadas, convites e pgTAP continuam sem validação nesta publicação; não foram usados dados fictícios em produção. Configuração de SUPABASE_SECRET_KEY e bootstrap do administrador não fazem parte deste deploy.
- Arquivos publicados: alterações existentes em src, public/sw.js, configurações, docs, migrações e testes. O projeto audiovisual não rastreado em videos permanece local. Não foram adicionadas dependências.
- Reprodução: `npm run lint`, `npm run build`, `npm run typecheck`, `npm test`, `npm run test:e2e`; executar build/typecheck sequencialmente. Após o deploy, conferir `/`, `/entrar`, `/admin`, `/robots.txt`, `/sitemap.xml` e `/api/health`; sem sessão, `/app` deve retornar ao login. Acompanhar o status Vercel do SHA enviado ao GitHub.

## 2026-11-14 - Jornada de jogo e acesso por convite

- A navegação mantém Jogadores na barra inferior e adiciona o atalho no cabeçalho. O atalho de tema agora é um ícone. As regras de jogo guardam a preferência de desempate no snapshot da sessão, e o organizador confirma o resultado antes da rotação.
- O acesso direto a `/admin` usa e-mail e senha e exige uma atribuição ativa em `platform_admins`. A migração `20261116124438` atualiza a função usada pelas operações privilegiadas. As atribuições existentes e as trilhas de auditoria continuam em uso.
- O administrador gera um link individual em Contas e testes. Configure `SUPABASE_SECRET_KEY` somente no servidor e `NEXT_PUBLIC_APP_URL` com o domínio público. No Supabase hospedado, desative **Allow new users to sign up** em Auth. A configuração local já desativa cadastro aberto. O link gerado no painel é compartilhado pelo administrador e dispensa o modelo de e-mail **Invite user**.

## 2026-11-16 - Evolução comercial, fase 1

- A landing remove a faixa de benefícios e apresenta uma vitrine de oito funcionalidades antes do preço. A navegação usa rolagem por toque, teclado e setas, com movimento suave conforme a preferência do usuário. O placar demonstrativo e os vídeos de fundo continuam nas seções existentes.
- Os cards de Como funciona usam Liquid Glass com fundo azul escuro, texto claro e fundo sólido quando a transparência é reduzida. Para a demonstração, abra `/`, vá para Recursos, deslize a lista ou use as setas e confira o bloco sobre o vídeo na seção anterior.
- A fase 2 cobre contas, cotas de rankas e de dias de futebol, além da conversão após o teste. A fase 3 cobre gestão de colaboradores, navegação administrativa e retenção de logs. Esta entrega não altera planos ou banco de dados.
- Validação local: lint, TypeScript, build webpack e 60 testes unitários aprovados. Smoke no Chrome em 320, 393 e 1350 px confirmou navegação por setas, gesto nas larguras móveis, reprodução dos dois vídeos, efeito Liquid Glass e preferências de movimento e transparência reduzidos. Sem migração ou publicação.

## 2026-11-16 - Evolução comercial, fase 2

- A migração `20261116152405` separa o limite de rankas do limite de dias de futebol. A conta teste ganha, por padrão, um ranka e um dia de futebol para usar em 30 dias a partir da criação do convite. O admin pode ajustar esses valores. A cota é da conta, com um encontro por data de São Paulo, e permite várias partidas durante o dia. Criar o ranka não abre um encontro automaticamente.
- O banco bloqueia novos dias e partidas fora da cota e preserva a leitura do histórico. Contas ativas existentes mantêm o acesso. Ativar uma conta pelo painel libera novos dias e permite marcar se a conta é pagante, independentemente do registro de recebimentos.
- Em `/admin`, abra **Contas e testes** e escolha **Adicionar conta** para gerar o link de convite. Abra **Ver conta** para ajustar o acesso e consultar os rankas com os cinco encontros mais recentes de cada grupo. Os portais públicos têm links diretos. Portais restritos continuam protegidos. O acompanhamento de incidentes nesta fase é da plataforma.
- Para demonstrar em ambiente de teste, crie uma conta com cota de um dia, use o convite para escolher a senha, crie um ranka, inicie o encontro e encerre-o após jogar. O banner informa o fim do teste, mantém o acesso aos resultados e oferece o botão Assinar via WhatsApp. Antes do fim, o aviso aparece nos últimos sete dias.
- Validação local: lint, TypeScript, build webpack, 60 testes unitários, 20 verificações SQL em PostgreSQL isolado e smoke HTTP com autenticação simulada. O comando `supabase test db` depende de uma instância Supabase local. A migração e os convites ainda não foram testados no Supabase hospedado. Nenhum deploy nesta fase.

## 2026-11-16 - Evolução comercial, fase 3

- O painel administrativo tem navegação retrátil no celular e atalhos para Visão geral, Contas, Financeiro, Plano, Incidentes e Manutenção. Os detalhes da conta permitem ajustar o limite de cada organização e inspecionar rankas, incluindo encontros recentes e partidas pendentes de revisão. A inspeção é somente leitura e registra auditoria.
- Em **Meus rankas → Menu → Equipe**, o dono gera um link por e-mail convidado, reabre links pendentes, cancela convites e remove acessos. Convites duram sete dias e reservam vaga. O padrão é de três colaboradores por organização. O convidado confirma o endereço com Supabase Auth e pode operar os rankas da organização. O limite de rankas próprios de uma nova conta criada por esse fluxo é zero até o admin liberar outro tipo de acesso.
- Para demonstrar em staging, crie um convite com e-mail de teste, abra o link, confirme o e-mail e aceite a vaga. Verifique que a conta acessa os rankas do grupo e que o menu de equipe está disponível ao dono. Em produção será necessário verificar `SUPABASE_SECRET_KEY`, o SMTP do Supabase Auth e o retorno permitido para `/auth/callback`.
- A manutenção está programada semanalmente, às segundas-feiras às 07h17 UTC no Cron. Consolida amostras de telemetria bruta com mais de 30 dias e mantém totais diários por um ano. Remove tentativas de acesso com mais de 14 dias e convites e autorizações temporárias vencidos há mais de 30 dias. Preserva partidas, histórico, auditoria privilegiada e incidentes. O painel mostra o resultado da última execução.
- Migrações desta fase: `20261116152414` e `20261116154800`. Aplicar depois da fase 2 em ordem de versão. A validação local usa PostgreSQL isolado, com simulação do agendador, e deixa a entrega por e-mail e a execução agendada hospedadas para a verificação após implantação.
- Resultados locais: lint, typecheck, build webpack e 60 testes unitários aprovados. O PostgreSQL isolado passou 48 verificações SQL das fases 2 e 3. O smoke com autenticação simulada verificou a página de convite, a equipe e a inspeção de rankas. O Chrome confirmou a navegação do admin e o status da limpeza em 320 e 1200 px, sem rolagem lateral da página. Sem deploy.

## 2026-11-16 - Publicação das fases comerciais 1 a 3

- Migrações de testes, colaboradores e retenção aplicadas no Supabase de produção. Os nomes locais foram alinhados às versões registradas no banco.
- Job `rankae-weekly-observability-retention` confirmado ativo às segundas-feiras, 07h17 UTC (04h17 em Brasília). A primeira execução e o envio real de convites ainda precisam de validação operacional.

## Cronômetro em segundo plano e coletes

- O Postgres encerra o jogo pelo prazo do cronômetro ou inicia a prorrogação a partir do fim do tempo normal. O empate ao fim da prorrogação mantém o fluxo de desempate.
- Com o aplicativo visível, o prazo dispara uma checagem imediata e apito após interação. Com a tela bloqueada, o cron processa os prazos e o Web Push entrega o placar e o tempo do envio, conforme as permissões do aparelho.
- As cores dos coletes são configurações das vagas em campo. Os identificadores internos das vagas continuam os mesmos para preservar placares e histórico.

## Rodízio de gandulas e fechamento do encontro

- Ao concluir uma partida, os gandulas registrados passam para o fim da ordem interna do time que aguarda. A ordem acompanha a formação ao renumerar o time.
- A configuração de isenção dos goleiros vale para o encontro aberto e os próximos. Pagamentos individuais e encontros encerrados são preservados. O lote padrão exclui isentos.
- A tela inicial usa o total de partidas concluídas do ranka, o último encontro encerrado e os gols e assistências creditados na semana local. O histórico reúne times renumerados pela formação de linha.
- O encerramento leva ao resumo com um link de WhatsApp que prepara a mensagem e um atalho para contribuições.

## Substituições, cartões e registro de gols com conexão instável

- A escalação identifica a entrada e a saída registradas em uma substituição e o mesmo registro aparece nos eventos. O cartão vermelho encerra a atuação naquela partida e mantém a presença para o próximo jogo.
- O gol que cruza o limite configurado pausa o cronômetro na mesma transação. A confirmação de continuar retoma a contagem. O navegador já congela a contagem enquanto o gol aguarda envio.
- Gols digitados na partida aberta podem ficar em uma fila deste aparelho, associada ao operador e à partida. O envio reaproveita a chave de idempotência. Uma troca do segmento do cronômetro ou encerramento em outro aparelho pode exigir revisão do placar. A navegação autenticada continua usando respostas da rede.
- O ícone instalável usa fundo azul e a marca verde dentro da margem de segurança. A tela de espera do modo instalado usa a mesma identidade.

## Compartilhamento do resumo do dia

- A mensagem do WhatsApp usa apenas as partidas concluídas da sessão encerrada. Traz o placar em ordem de jogo, todos os líderes empatados e os elencos dos destaques únicos por time.
- O portal público recebe o filtro da data do encontro. Links protegidos por PIN mantêm o fluxo de acesso existente. O resumo omite a URL quando o portal estiver desativado ou depender de um token que apenas o organizador possui.
- Para verificar, abra Estatísticas do último encontro encerrado, clique em Compartilhar no WhatsApp e confira a mensagem preenchida.

## Convites e operação de quadra

- O convite de equipe reserva uma vaga e é consumido na transação que cria a conta e concede a associação. A criação usa a API administrativa apenas no servidor.
- O acesso à quadra é temporário, condicionado a um link aleatório e a um PIN. A primeira validação salva um identificador no navegador. O dono pode revogar o acesso, que também termina junto com o encontro ou em 24 horas. O link permite operações de jogo somente na sessão vinculada e identifica seu uso na auditoria.
- Após a formação inicial, jogadores de linha que chegam entram no primeiro time da espera com vaga. A tela de times também pode registrar a chegada e direcionar a pessoa a um time. O novo sorteio age apenas sobre os times da espera escolhidos.
- O modo padrão sorteia os dois primeiros times. Há opções para sortear toda a lista ou sortear separadamente cada bloco de dois times, respeitando a ordem de chegada entre os blocos.


## Torneios mata-mata

- O módulo tem elencos próprios e acesso do dono da conta. Aceita 2 a 16 equipes com folgas quando necessário e disputa de terceiro quando há duas semifinais disputadas. Empate exige informar qual equipe venceu o desempate externo ao placar.
- A quantidade de titulares inclui o goleiro. GK na lista marca a posição, e cada partida tem escalação e substituições próprias. Depois do primeiro jogo começar, os elencos ficam fixos para preservar o histórico.
- O persistidor usa uma linha por torneio com o estado validado pelo domínio no servidor, revisão otimista e registro de idempotência. As tabelas não dão acesso ao cliente autenticado ou anônimo. Os procedimentos são acessíveis somente ao servidor com SUPABASE_SECRET_KEY.
- A mesa tem link aleatório, PIN com bloqueio após cinco erros, cookie de dispositivo e validade máxima de 24 horas. Pode escalar, cronometrar e registrar eventos somente no torneio vinculado. Gerar outro link revoga sessões existentes.
- A página pública é opcional e exibe nomes esportivos, chaveamento e dados das partidas confirmadas. O goleiro menos vazado é calculado pelo total de gols sofridos entre goleiros com tempo em campo. Empates nas estatísticas são exibidos juntos.
- Para reproduzir em desenvolvimento ou staging, aplique a migração 20261216163406 e configure a chave secreta apenas no servidor. Entre em Meus rankas → Torneios e crie quatro equipes. Importe os elencos com GK, defina a ordem, escale as duas equipes e registre eventos. Confira o resultado em uma segunda janela, tanto pela mesa com PIN quanto pela página pública após publicar. Revogue o acesso e atualize a janela da mesa para conferir o bloqueio.


## Torneios por ranka

- O ranka é o grupo de futebol. No início de cada ranka, o dono encontra Torneios do ranka ao lado da operação normal de jogo. A lista e a criação usam o identificador do grupo, com autorização do dono validada no servidor e na transação de vínculo.
- Torneios existentes sem grupo podem ser vinculados pelo dono, selecionando explicitamente o ranka. Resultados, links públicos e links de mesa mantêm seus identificadores. As rotas administrativas antigas redirecionam à seleção de rankas ou ao grupo do torneio.
- Para validar, entre em dois rankas da mesma conta, crie um torneio no primeiro e confira que só aparece nele. Tente abrir o endereço administrativo trocando o identificador do grupo e confira o bloqueio.


## Revisão das configurações de torneio

- Antes do primeiro jogo, o dono pode alterar nome, quantidade de equipes, limite de elenco, titulares e tempos gerais. Elencos podem ser salvos abaixo do limite, desde que tenham goleiro. A escalação continua exigindo a quantidade configurada de titulares e um único goleiro.
- Alterar a quantidade de equipes exige remontar o chaveamento. Alterar apenas o número de titulares limpa as escalações existentes. Mudar as durações gerais preserva as durações personalizadas em partidas. Após o primeiro jogo começar, mudanças de tempos ficam disponíveis nas partidas que ainda estão no pré-jogo.
- O atalho Torneios aparece no topo e na navegação inferior de cada ranka que o dono pode administrar, incluindo a lista e as partidas de seu torneio. O acesso da mesa por PIN continua separado da administração.


## Capitão, banco e conferência de torneios

- Capitão e banco têm credenciais por equipe e por torneio, separadas do PIN da mesa. O servidor guarda hash das senhas e sessões revogáveis de 24 horas, com bloqueio após tentativas inválidas. O quadro tático é privado para aquela equipe e a organização. A projeção do adversário passa apenas nome e placar e as peças de simulação são genéricas.
- A mesa pode lançar um gol pela equipe e completar autoria e assistência no jogo ou na conferência. O banco pode completar somente gols pendentes do próprio time. A revisão aceita atletas inscritos, incluindo reservas. Minutagem usa apenas as entradas e saídas registradas, e gols sem autoria contam no placar.
- Formato inicial da importação: nome na primeira linha, um atleta por linha, uma linha em branco entre times. O primeiro atleta vira goleiro. A prévia é obrigatória e o salvamento é atômico.
- A premiação usa resultados confirmados. O goleiro automático é escolhido pela taxa de gols sofridos entre goleiros com a minutagem mínima do torneio e registros de gols sofridos completos. O dono pode definir o goleiro na premiação final.
- Para reproduzir, crie quatro equipes e o chaveamento, gere os dois links para uma delas e abra em sessões distintas. Defina titulares e arraste peças pelo capitão. Inicie pela mesa, pause e retome, registre um gol sem autor e atribua-o pelo banco. Registre uma troca pelo banco, confira o placar e confirme o resultado depois de encerrar. Revogue um link e confira o bloqueio da sessão anterior.


## PIN de equipe e roteiros de operação

- Novos links de capitão e time usam usuário em minúsculas e exatamente quatro dígitos, inclusive zeros à esquerda. O PIN continua associado ao link aleatório, com bloqueio por tentativas, sessão temporária e permissões limitadas à função e à equipe. Senhas antigas continuam válidas até a regeneração ou revogação do link.
- A área Compartilhar do organizador inclui textos copiáveis para capitão, banco, mesa, grupo geral e organização. Os textos são montados com o nome e a quantidade de titulares do torneio e não incluem credenciais.
