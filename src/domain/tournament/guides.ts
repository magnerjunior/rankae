type Guide = { title: string; message: string };

export function tournamentGuides(name: string, starters: number): Guide[] {
  return [
    {
      title: "Capitães",
      message: `*Capitães | ${name}*

1. Abra o Link de capitão recebido no privado. Entre com seu usuário e PIN.
2. Selecione a partida e escale ${starters} titulares, contando um goleiro. Quando o elenco tem um único goleiro, ele já aparece como titular.
3. Se quiser, organize os reservas por prioridade. No campo, arraste os titulares, indique as posições ou escolha um esquema pronto. Você pode usar peças de um adversário simulado para conversar sobre a tática.
4. Toque em *Salvar escalação e tática* antes de a mesa iniciar o jogo. Você pode reaproveitar a escalação anterior quando ela estiver disponível.
5. Quando o jogo começar, as trocas são registradas pelo Link do time ou pela mesa. Combine com alguém do banco quem vai cuidar disso.`,
    },
    {
      title: "Responsáveis pelo banco",
      message: `*Banco de reservas | ${name}*

1. Abra o Link do time recebido no privado e entre com usuário e PIN. Na partida, você acompanha o relógio e o placar da mesa.
2. Registrar substituições pelo celular é opcional. Se quiser registrar, marque quem sai e quem entra e toque em *Registrar substituição*. Combine para uma pessoa do banco fazer isso.
3. Quando a mesa lançar um gol para seu time sem identificar o autor, vai aparecer *Gol com autoria pendente*. Informe quem marcou e, se houve, quem deu a assistência. A autoria atualiza as estatísticas do gol que já está no placar.
4. Se uma troca ou autoria ficar pendente, avise a mesa antes de ela confirmar o resultado.`,
    },
    {
      title: "Grupo geral do torneio",
      message: `*Como vai funcionar o torneio | ${name}*

• Cada capitão prepara a escalação antes da partida. São ${starters} titulares por time, incluindo o goleiro.
• A mesa organiza a ordem dos confrontos, controla início, pausa, retomada, intervalo e encerramento. Os jogos seguem o tempo combinado. Dois gols não encerram a partida.
• A mesa registra o placar e os eventos oficiais. O responsável pelo banco pode, se quiser, marcar as trocas do próprio time e completar o autor e a assistência dos gols que a mesa já lançou.
• Se a equipe não usar o celular para registrar as trocas, pode informar à mesa depois quem fez os gols. A mesa confere o placar e a autoria antes de confirmar o resultado.
• No mata-mata, os vencedores avançam. Quando houver disputa de terceiro, ela aparece no chaveamento. Se houver empate, o desempate combinado é resolvido em quadra e a mesa registra o vencedor.
• Acompanhe confrontos, resultados confirmados, pódio e estatísticas pelo link público quando a organização compartilhar. Os destaques incluem artilharia, melhor goleiro, defesa menos vazada, assistências e participações em gols.`,
    },
    {
      title: "Mesa e operação",
      message: `*Mesa de jogo | ${name}*

1. Abra o link da Mesa e digite o PIN. Confira a ordem dos confrontos e as escalações no pré-jogo antes de iniciar.
2. Inicie o cronômetro. Use *Pausar* e *Retomar* em caso de interrupção. Avance para o intervalo e depois inicie o segundo tempo. Se precisar, encerre manualmente.
3. Use *+ Gol* na equipe correta para lançar rápido. Quando souber, informe autor e assistência. Se não souber, deixe a autoria pendente para o time completar. Registre também pênaltis, cartões e trocas quando couber.
4. No fim, confira o placar, corrija os eventos e acrescente gols que ficaram faltando. Dá para indicar um reserva como autor. O resultado pode ser confirmado com um gol sem autoria, se ninguém souber quem marcou.
5. Se o placar terminou empatado, indique quem venceu o desempate. Confirme o resultado para atualizar o chaveamento. Confira a página pública se o organizador já a tiver publicado.`,
    },
    {
      title: "Organização do torneio",
      message: `*Checklist da organização | ${name}*

1. Confira equipes, atletas, titulares e tempos em *Configurações* antes do primeiro jogo. Cadastre os escudos e importe os elencos em blocos. O primeiro atleta do bloco é marcado como goleiro.
2. Monte o chaveamento por sorteio ou manualmente. Confira a ordem das partidas e as durações específicas no pré-jogo.
3. Em *Compartilhar*, gere os links de capitão, time e mesa. Envie usuário e PIN no privado. Gere o link público para o grupo e deixe os acessos de operação com seus responsáveis.
4. Combine quem controla a mesa, quem cuida do banco e como será o desempate. Antes de confirmar cada resultado, confira placar e autoria. Gols sem autor contam para a equipe.
5. Ao final, confira pódio, artilharia e a premiação do goleiro. Se os registros forem insuficientes, a organização pode indicar o melhor goleiro. Compartilhe a página de resultados e revogue links de operação que não forem mais necessários.`,
    },
  ];
}
