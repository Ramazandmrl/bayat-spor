// Lig kataloğu. src: verinin geldiği kaynak bağdaştırıcısı (espn | el | tsdb).
const espnF = (slug, name) => ({ key: slug, name, sport: 'futbol', src: 'espn', espnSport: 'soccer', slug });
const tsdb = (id, name, tsdbName, sport) => ({ key: `tsdb-${id}`, name, sport, src: 'tsdb', tsdbId: id, tsdbName, limited: true });

export const GROUPS = [
  {
    title: 'Türkiye',
    leagues: [
      espnF('tur.1', 'Süper Lig'),
      tsdb(4676, 'TFF 1. Lig', 'Turkish 1 Lig', 'futbol'),
      tsdb(4679, 'TFF 2. Lig', 'Turkish 2 Lig', 'futbol'),
      tsdb(4475, 'Basketbol Süper Ligi', 'Turkish Basketbol Super Ligi', 'basketbol'),
      tsdb(5693, 'Türkiye Basketbol Ligi', 'Turkish Basketball First League', 'basketbol'),
      tsdb(5932, 'Kadınlar Basketbol Süper Ligi', 'Kadınlar Basketbol Süper Ligi', 'basketbol'),
    ],
  },
  {
    title: 'Basketbol',
    leagues: [
      { key: 'el', name: 'EuroLeague', sport: 'basketbol', src: 'el', comp: 'E' },
      { key: 'eurocup', name: 'EuroCup', sport: 'basketbol', src: 'el', comp: 'U' },
      { key: 'nba', name: 'NBA', sport: 'basketbol', src: 'espn', espnSport: 'basketball', slug: 'nba' },
    ],
  },
  {
    title: 'Avrupa Kupaları',
    leagues: [
      espnF('uefa.champions', 'Şampiyonlar Ligi'),
      espnF('uefa.europa', 'Avrupa Ligi'),
      espnF('uefa.europa.conf', 'Konferans Ligi'),
    ],
  },
  {
    title: 'Avrupa Ligleri',
    leagues: [
      espnF('eng.1', 'Premier Lig (İngiltere)'),
      espnF('esp.1', 'La Liga (İspanya)'),
      espnF('ger.1', 'Bundesliga (Almanya)'),
      espnF('ita.1', 'Serie A (İtalya)'),
      espnF('fra.1', 'Ligue 1 (Fransa)'),
      espnF('ned.1', 'Eredivisie (Hollanda)'),
      espnF('por.1', 'Primeira Liga (Portekiz)'),
      espnF('bel.1', 'Pro League (Belçika)'),
      espnF('sco.1', 'Premiership (İskoçya)'),
      espnF('aut.1', 'Bundesliga (Avusturya)'),
      espnF('gre.1', 'Süper Lig (Yunanistan)'),
      espnF('den.1', 'Superliga (Danimarka)'),
      espnF('swe.1', 'Allsvenskan (İsveç)'),
      espnF('nor.1', 'Eliteserien (Norveç)'),
      espnF('rus.1', 'Premier Lig (Rusya)'),
      espnF('eng.2', 'Championship (İngiltere)'),
      espnF('esp.2', 'La Liga 2 (İspanya)'),
      espnF('ger.2', '2. Bundesliga (Almanya)'),
      espnF('ita.2', 'Serie B (İtalya)'),
      espnF('fra.2', 'Ligue 2 (Fransa)'),
    ],
  },
];

export const LEAGUES = GROUPS.flatMap((g) => g.leagues);
export const byKey = (key) => LEAGUES.find((l) => l.key === key);
