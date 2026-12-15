// Configuração do site. Veja o README para ligar as avaliações compartilhadas.
window.BAB_CONFIG = {
  // pasta onde estão data/ (na prévia, um nível acima)
  base: "",
  // mostrar a abertura animada em toda visita (prévia) ou só na primeira (site)
  introSempre: false,
  // Avaliações compartilhadas entre todos os foliões (Supabase, plano gratuito).
  // Deixe vazio para guardar as notas só no aparelho de cada pessoa.
  supabaseUrl: "https://gjvnzzdnrjzklnxywqct.supabase.co",
  supabaseAnonKey: "sb_publishable_f8BCqdzkl0dwBd-_ddonUg_NltYtMMf",

  // Serviço de rotas a pé (OpenStreetMap). Troque se ele ficar lento.
  rotaPe: "https://routing.openstreetmap.de/routed-foot/route/v1/foot/",

  // Mapa de fundo. O padrão é o do OpenStreetMap (grátis, sem chave); no tema escuro as cores são invertidas.
  // Se o site crescer muito, troque por um serviço com chave gratuita (ex.: MapTiler ou Stadia Maps).
  tiles: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '© <a href="https://www.openstreetmap.org/copyright">colaboradores do OpenStreetMap</a>'
  }
};
