export const affinities = {
  "Reforço": {strong:"Corpo", steady:"Vontade", item:"cobre", effect:"O peso da sua aura firma a estrutura e torna perceptível a menor vibração."},
  "Emissão": {strong:"Percepção", steady:"Agilidade", item:"cristal", effect:"Um pulso de aura se desprende da sua mão e devolve um eco à distância."},
  "Transmutação": {strong:"Agilidade", steady:"Percepção", item:"fio", effect:"Sua aura adquire a textura de uma linha flexível e acompanha os movimentos do ar."},
  "Materialização": {strong:"Percepção", steady:"Vontade", item:"lente", effect:"Uma pequena lente de aura toma forma, deixando visíveis marcas escondidas."},
  "Manipulação": {strong:"Vontade", steady:"Agilidade", item:"bussola", effect:"Por um instante, as peças soltas seguem o ritmo que você dita com os dedos."},
  "Especialização": {strong:"Vontade", steady:"Percepção", item:"selo", effect:"Entre duas batidas do seu coração, você percebe a lembrança mais forte deixada ali."},
};
export const items = {
  cobre:"Medalha de cobre", cristal:"Cristal de eco", fio:"Fio de seda de tempestade",
  lente:"Lente de quartzo", bussola:"Bússola de bolso", selo:"Selo de cera azul",
  ficha:"Ficha do cais", carta:"Carta de maré", vidro:"Vidro de farol", sino:"Guizo de neblina",
  passe:"Passe de navegante", mapa:"Mapa de corrente aérea", agulha:"Agulha do Limiar", memoria:"Concha das lembranças",
};

function scene(chapter, title, text, speaker, quote, details, discovery, choices) {
  return {chapter,title,text,speaker,quote,details,discovery,choices:choices.map((c,i)=>({
    id:["a","b","c"][i],label:c[0],attribute:c[1],to:c[2],cost:i===2?1:0,
  }))};
}
export const world={
  pier:scene(1,"O último dirigível",
    "O último dirigível repousa junto ao farol de Porto Âmbar. Enquanto os estivadores recolhem as amarras, uma mensageira atravessa o cais com um lacre partido na palma da mão.",
    "Yara","Tem uma encomenda a bordo que saiu daqui amanhã. Preciso que você a encontre antes da partida.",
    "a última amarra do dirigível","O lacre traz duas impressões opostas da mesma gaivota.",[
      ["Examinar o lacre","Percepção","manifest"],["Subir pela amarra","Agilidade","rigging"],["Sentir a aura da carga","Vontade","hold"]]),
  manifest:scene(2,"Um nome na margem",
    "O livro de embarque tem uma folha dobrada para dentro. Na margem, a coletora anotou as idades dos passageiros em vez dos nomes. Todos têm exatamente a sua.",
    "Ima, escrivã do porto","O nome que falta só aparece por transparência.",
    "a página dobrada","Uma janela redonda desenha o número do porão no papel fino.",[
      ["Ler a folha contra a luz","Percepção","hold"],["Seguir a escrivã pelo convés","Agilidade","deck"],["Revelar o registro oculto","Vontade","archive"]]),
  rigging:scene(2,"Acima do nevoeiro",
    "Do alto da enxárcia, você vê um segundo casco sobreposto ao primeiro. Um garoto de macacão amarra fitas de aviso a degraus que parecem inteiros.",
    "Téo, aprendiz de bordo","O casco de cima é o de amanhã. Cuidado onde pisa!",
    "a passarela entre os cascos","Na sombra do balão, o alçapão de inspeção está entreaberto.",[
      ["Sustentar a passarela","Corpo","deck"],["Saltar até o alçapão","Agilidade","hold"],["Tocar a sombra do casco","Vontade","archive"]]),
  hold:scene(3,"Carga sem destinatário",
    "Setenta caixas de chá e uma caixa que respira. A madeira estala com o ritmo das ondas. Yara se ajoelha e encosta a orelha na dobradiça.",
    "Yara","Escute bem. Tem alguém lá dentro pedindo que a gente não abra ainda.",
    "a caixa que respira","Debaixo do fecho há o desenho de uma lanterna com duas chamas.",[
      ["Decifrar as batidas","Percepção","archive"],["Levar a caixa ao convés","Corpo","deck"],["Ouvir o eco pela aura","Vontade","bell"]]),
  deck:scene(3,"O convés dividido",
    "Duas sombras se alongam sob o leme. A capitã mantém a mão entre as duas agulhas da bússola para que nenhuma aponte o caminho errado.",
    "Capitã Mara","O farol está chamando dois navios. Vamos ter que responder por um deles.",
    "as agulhas da bússola","A agulha mais antiga oscila sempre que a sirene se cala.",[
      ["Comparar as duas sombras","Percepção","archive"],["Atracar sob a varanda","Agilidade","bell"],["Afinar o leme com aura","Vontade","bell"]]),
  archive:scene(4,"O arquivo das marés",
    "Uma escada de serviço liga o navio ao arquivo do farol. No chão há mapas de rotas que ninguém percorreu e, na prateleira, um cilindro marcado com a letra de Yara.",
    "Ima, escrivã do porto","Eu cataloguei todos os regressos. Esse é o primeiro que chegou antes da partida.",
    "o cilindro de rota","Uma rota marcada em âmbar termina na terceira badalada.",[
      ["Reconstruir a rota","Percepção","lens"],["Erguer a grade do sino","Corpo","bell"],["Rastrear a escrita de Yara","Vontade","lens"]]),
  bell:scene(5,"A terceira badalada",
    "O sino da torre continua tocando depois de perder o badalo. Na varanda, uma segunda Yara segura a corda. Ela veste o uniforme gasto de quem passou anos esperando.",
    "Yara do outro cais","Eu não mandei um objeto. Mandei o caminho de volta.",
    "a corda imóvel","Cada toque aproxima as duas varandas por um breve instante.",[
      ["Cronometrar o próximo toque","Percepção","lens"],["Atravessar entre as varandas","Agilidade","lantern"],["Responder à outra Yara","Vontade","lens"]]),
  lens:scene(6,"A lente rachada",
    "Uma rachadura na grande lente recorta o porto ao meio. O pacote chegou à sua posição por um elevador de correntes. De dentro dele escorre uma luz que projeta as ruas desaparecidas.",
    "Yara","Se a gente mostrar o porto inteiro para a lente, ela vai saber qual é o caminho de casa.",
    "a face partida da lente","As duas metades se encaixam quando a chama baixa.",[
      ["Alinhar os reflexos","Percepção","lantern"],["Girar o aro de bronze","Corpo","lantern"],["Prender o reflexo com aura","Vontade","lantern"]]),
  lantern:scene(7,"A escolha do faroleiro",
    "A caixa se abre. Dentro há uma lanterna acesa por um pequeno inseto luminoso. Só resta escolher quem verá o sinal primeiro, o porto à deriva ou o navio entre os dois tempos.",
    "Capitã Mara","As duas rotas cabem no mapa. Mas uma delas terá de esperar pela próxima maré.",
    "a alça da lanterna","O vento muda e a chama responde à sua mão.",[
      ["Sinalizar para a cidade perdida","Percepção","cityend"],["Guiar o dirigível para casa","Agilidade","shipend"],["Manter as duas luzes por um instante","Vontade","bothend"]]),
};
const endings={
  cityend:["A praça que voltou","A praça esquecida de Porto Âmbar reaparece quando as duas torres dão a hora. Das casas chegam cheiros de café e de tinta fresca. Yara guarda o nome de quem guiou aquelas janelas de volta."],
  shipend:["A última atracação","O dirigível atraca sob aplausos. A capitã desce com uma carta da outra margem e a outra Yara sorri do alto da torre. A travessia finalmente tem uma tripulação."],
  bothend:["Entre duas marés","As duas luzes permanecem acesas por um batimento. É o bastante para que navio e cidade troquem um sinal. Nos próximos anos, Porto Âmbar saberá onde procurar a sua outra metade."],
};
for(const [key,[title,text]] of Object.entries(endings)){
  world[key]={chapter:8,title,text,speaker:"Yara",quote:"Guarde a agulha. Quem volta de lá sempre tem uma história para a praça.",details:"o cais",discovery:"",choices:[],finished:true};
}
const firstCase="O último dirigível";
const secondCase="O leilão das lembranças";
for(const [id,node] of Object.entries(world)){
  node.caseNumber=1;node.caseTitle=firstCase;
  node.art=["archive","bell","lens","lantern"].includes(id)?"lens":"harbor";
  if(node.finished){
    node.nextAdventure="market";
    node.nextAdventureLabel="Investigar o leilão das lembranças";
  }
}
const marketCase={
  market:scene(1,"O leilão das lembranças",
    "Um mercado flutuante ocupa a enseada onde o dirigível passou a noite. Sobre o balcão de um leiloeiro, conchas sussurram lembranças da cidade. Uma delas canta a cantiga de uma menina que já esqueceu as palavras.",
    "Mina, a remadora","Eu lembro que minha mãe cantava pra mim. Só queria lembrar como era.",
    "o pregão da plataforma","Na borda da concha há um vestígio de tinta violeta, usada pelos barqueiros da enseada.",[
      ["Examinar a marca da concha","Percepção","ledger"],["Seguir o bote violeta","Agilidade","ferry"],["Buscar a memória pelo Nen","Vontade","ferry"]]),
  ledger:scene(2,"A contabilidade da saudade",
    "Os nomes dos vendedores se apagam do livro quando a tinta seca. Uma roda de papel perfurado toca atrás do balcão. Em cada furo, você ouve uma nota da cantiga esquecida.",
    "Seu Nilo, o afinador","Quem recolheu as memórias morreu faz vinte anos. A dívida é que continuou trabalhando.",
    "o livro de registro","No rodapé aparece uma ordem antiga para o realejo tocar até a última cobrança.",[
      ["Ler a cláusula apagada","Percepção","organ"],["Travar a roda do registro","Corpo","organ"],["Escutar o contrato pela aura","Vontade","organ"]]),
  ferry:scene(2,"O barco das coisas esquecidas",
    "Embaixo dos tablados, um bote faz sozinho a volta das barracas. Campainhas de latão recolhem os sons que as pessoas deixam escapar. Há uma delas vibrando com uma risada de criança.",
    "Mina, a remadora","Eu reconheço a risada. É a minha, quando me faltava um dente!",
    "o bote sob o tablado","Um tubo vermelho leva as vozes recolhidas até o realejo central.",[
      ["Ouvir cada campainha","Percepção","organ"],["Alcançar o barco à deriva","Agilidade","organ"],["Seguir o som por emissão de aura","Vontade","organ"]]),
  organ:scene(3,"O realejo da maré",
    "A cada nota, uma lembrança atravessa os tubos do velho realejo e se fecha dentro de uma concha. Mina tem a mão na manivela. Parar tudo agora devolveria o silêncio. Reverter o movimento pode trazer o canto de volta.",
    "Seu Nilo, o afinador","Para desmontar o mecanismo, você precisa saber onde a música começa.",
    "a manivela do realejo","A primeira nota é o sopro dos barqueiros empurrando a proa para fora da lama.",[
      ["Reconstituir a primeira nota","Percepção","refrain"],["Girar a manivela ao contrário","Corpo","refrain"],["Afinar a mola com Nen","Vontade","refrain"]]),
  refrain:scene(4,"A quem pertence uma canção?",
    "A cantiga volta aos lábios de Mina. Outras cem conchas começam a se abrir. O pregão fica em silêncio enquanto as pessoas esperam para descobrir o que haviam deixado ali.",
    "Mina, a remadora","Aquela ali é minha. As outras, a gente devia entregar como?",
    "a cesta das conchas","Ao amanhecer, o mercado guarda o som de uma decisão que ninguém vai esquecer.",[
      ["Devolver cada concha em mãos","Percepção","shellend"],["Abrir as conchas sobre a enseada","Agilidade","chorusend"],["Fazer a aura guiar cada eco","Vontade","shellend"]]),
  shellend:{chapter:5,title:"Uma concha para cada nome",text:"As famílias formam uma fila por toda a ponte. Mina atravessa o mercado levando os ecos em sua canoa e, pela primeira vez, a tripulação do farol consegue lembrar a voz de quem o construiu.",speaker:"Mina, a remadora",quote:"Essa ficou sem nome. Guarda com você. Amanhã a gente procura juntos.",details:"o mercado",discovery:"",choices:[],finished:true},
  chorusend:{chapter:5,title:"O coro das barcaças",text:"As memórias atravessam a praça como um bando de andorinhas. Algumas encontram o ouvido de onde saíram. Outras chegam a gente nova, e o mercado ganha canções que ninguém conseguiria cantar sozinho.",speaker:"Mina, a remadora",quote:"Escuta. Já fizeram uma segunda voz para a nossa cantiga.",details:"a enseada",discovery:"",choices:[],finished:true},
};
for(const node of Object.values(marketCase)){
  node.caseNumber=2;node.caseTitle=secondCase;node.art="harbor";
  if(node.finished){node.nextAdventure="pier";node.nextAdventureLabel="Rejogar O último dirigível";}
}
Object.assign(world,marketCase);
export const passages={
  market:["O desenho na borda se revela sob a unha, ainda úmido da pintura do barco.","Você aproveita o espaço deixado por uma vendedora e salta do tablado para a passarela dos barqueiros."],
  ledger:["Um pedaço de vidro escuro torna a tinta antiga legível. A letra tem exatamente o tamanho das notas perfuradas.","A engrenagem para entre suas mãos. O livro deixa de apagar os nomes."],
  ferry:["Uma das campainhas soa fora de tom quando Mina põe a mão na água.","O casco de vocês encosta no bote vazio e a sua mão encontra o cabo de reboque."],
  organ:["Você canta no tubo mais curto. O realejo devolve a primeira nota da sequência.","Você trava o cotovelo e a manivela começa a girar no sentido do vento."],
  refrain:["Você pede às pessoas que descrevam a forma do som perdido. Aos poucos, as respostas se encontram.","Você ergue a cesta no alto da passarela e solta as conchas uma por uma sobre o vento."],
  pier:["Você gira o lacre sobre a palma e compara os dois relevos.","Você alcança a escada de cabos antes que os estivadores recolham a ponta."],
  manifest:["Contra o céu, a folha exibe um segundo manifesto, escrito de baixo para cima.","Você se mistura a três carregadores e acompanha os passos de Ima."],
  rigging:["Seu ombro sustenta a travessa até que Téo consiga fixar o último nó.","Você se embala com o casco antigo e solta a corda sobre o alçapão do presente."],
  hold:["Você replica com a unha as pancadas mais espaçadas e uma batida dupla responde.","Com os braços em volta da caixa, você sente o peso se deslocar na direção do farol."],
  deck:["Você risca o contorno das sombras com giz. Uma delas se move antes do navio.","Você espera os cascos coincidirem e joga a amarra na varanda certa."],
  archive:["Você dobra um mapa por cima do outro até a costa desenhar um único perfil.","Seus ombros erguem a grade o bastante para Yara enfiar uma cunha sob o trilho."],
  bell:["Entre um toque e outro, você conta sete ondas pequenas e uma grande.","Você apoia o pé na varanda que ainda não chegou e sente a pedra surgir debaixo da bota."],
  lens:["Um dos reflexos pisca. Você alinha o horizonte usando a cidade que respira.","O aro gira com um estalo e a luz do porto corre por toda a câmara."],
  lantern:["Ao inclinar a lanterna, você vê as janelas da outra margem se acenderem uma depois da outra.","Você gira o facho até que o vulto do dirigível responda com três lampejos."],
};
export const complications={
  market:["Um balaio escapa do balcão e acerta sua canela.","Uma onda atravessa o tablado. Você segura a concha, mas bate o ombro num mourão."],
  ledger:["A borda da roda marca seu dedo antes de parar.","A correia se solta e você precisa deitar sobre o livro para proteger os nomes."],
  ferry:["Um gancho de ferro arranha sua palma na borda do bote.","O bote gira de repente e você se firma no banco com o joelho ferido."],
  organ:["A velha mola belisca sua mão.","Uma nota grave sacode os tubos. Você tropeça no fole e machuca a costela."],
  refrain:["Uma concha se abre de repente e aperta seu pulso.","A maré faz a cesta virar. Você recolhe os últimos ecos entre as pedras, com as mãos raladas."],
  pier:["A ponta de uma corda queima sua mão quando o navio balança.","O vento arranca o chapéu de Yara. Vocês o recuperam, mas você machuca o ombro na amurada."],
  manifest:["O papel corta sua mão e Ima faz você esperar enquanto procura um pano.","Uma gaveta emperrada despenca na sua canela. A escrivã tira a folha de baixo dela."],
  rigging:["Uma farpa varre seu braço antes que Téo prenda o cabo.","Uma rajada dobra a escada de cordas e você bate no casco antes de se firmar."],
  hold:["Ao abrir espaço, você raspa os dedos no aro de uma caixa.","As caixas deslizam quando o casco aderna. Uma delas prensa seu tornozelo por um instante."],
  deck:["O leme dá um tranco e resvala no seu ombro.","A sombra do segundo navio atravessa o seu corpo. Seus joelhos cedem antes de Mara alcançar sua mão."],
  archive:["Você esbarra em uma estante e segura os mapas com o cotovelo machucado.","O contrapeso da escada despenca. Você protege o cilindro, mas cai nos últimos degraus."],
  bell:["A vibração do parapeito faz seus dedos latejarem.","A badalada chega cedo. Você atravessa com as mãos nos ouvidos e tropeça na varanda."],
  lens:["Uma lasca fina escapa do encaixe e arranha seu pulso.","A luz atinge você antes de o aro travar. Por um instante seus olhos veem duas salas e você cai."],
  lantern:["O vidro está mais quente do que parece e deixa uma marca na sua palma.","A rajada apaga a chama. Você a reacende com as mãos em concha, mesmo quando o metal começa a queimar."],
};
export const memes=[
  {id:"aura-farming",label:"Farmar aura",attribute:"Vontade",cost:0,index:2,detail:"Você espera o segundo exato em que o vento estende seu casaco. Até o ruído do cais dá uma pausa para a sua entrada."},
  {id:"mogging",label:"Mandar um mogging",attribute:"Corpo",cost:0,index:1,detail:"Você desafia a tripulação a uma disputa amistosa de poses. Um marinheiro alinha o queixo, tenta acompanhar e acaba rindo primeiro."},
  {id:"leitura-de-chat",label:"Ler o chat",attribute:"Percepção",cost:0,index:0,detail:"Você chama de chat o cochicho dos estivadores. Entre três palpites absurdos, alguém deixa escapar a pista certa."},
  {id:"lore-drop",label:"Meter o lore drop",attribute:"Percepção",cost:0,index:0,detail:"Você relembra uma história tão específica do porto que Yara pede para ouvir o último detalhe de novo."},
  {id:"lock-in",label:"Dar um lock in",attribute:"Agilidade",cost:0,index:1,detail:"Você deixa as vozes do fundo virarem um ruído só e acompanha o instante em que tudo entra em sincronia."},
];
export function visibleScene(id){
  const {details,discovery,choices,nextAdventure,...rest}=world[id];
  return {...rest,choices:choices.map(({to,...choice})=>choice),memes:rest.finished?[]:memes.map(({detail,index,...m})=>m)};
}
