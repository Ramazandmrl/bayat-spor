// Kaynaklardan İngilizce gelen istatistik ve mevki adlarının Türkçe karşılıkları.
const STAT = {
  'fouls': 'Faul', 'fouls committed': 'Yapılan faul', 'fouls suffered': 'Kazanılan faul', 'yellow cards': 'Sarı kart', 'red cards': 'Kırmızı kart',
  'offsides': 'Ofsayt', 'corner kicks': 'Korner', 'saves': 'Kurtarış', 'possession': 'Topla oynama (%)', 'shots': 'Şut', 'total shots': 'Şut',
  'on goal': 'İsabetli şut', 'shots on goal': 'İsabetli şut', 'shots on target': 'İsabetli şut', 'on target %': 'Şut isabeti (%)',
  'penalty goals': 'Penaltı golü', 'penalty kicks taken': 'Kullanılan penaltı', 'accurate passes': 'İsabetli pas', 'passes': 'Pas',
  'pass completion %': 'Pas isabeti (%)', 'cross %': 'Orta isabeti (%)', 'long balls %': 'Uzun top isabeti (%)', 'blocked shots': 'Engellenen şut',
  'effective tackles': 'Başarılı top kapma', 'tackles': 'Top kapma', 'tackle %': 'Top kapma başarısı (%)',
  'effective clearances': 'Başarılı uzaklaştırma', 'clearances': 'Uzaklaştırma', 'starts': 'İlk 11', 'appearances': 'Maç',
  'starts-substitute appearances': 'İlk 11 (yedek girdiği)', 'clean sheets': 'Gol yemeden', 'shots faced': 'Karşılaşılan şut',
  'total goals': 'Gol', 'goals': 'Gol', 'assists': 'Asist', 'goal assists': 'Asist', 'clean sheet': 'Gol yemeden', 'goals against': 'Yenen gol',
  'goals conceded': 'Yenen gol', 'minutes': 'Dakika', 'games played': 'Maç', 'games started': 'İlk beş',
  'fg': 'Saha içi (isabet-deneme)', 'field goal %': 'Saha içi (%)', 'field goal pct': 'Saha içi (%)', 'field goals made-attempted': 'Saha içi (isabet-deneme)',
  '3pt': 'Üçlük (isabet-deneme)', 'three point %': 'Üçlük (%)', '3-point field goals made-attempted': 'Üçlük (isabet-deneme)', '3-point field goal percentage': 'Üçlük (%)',
  'ft': 'Serbest atış (isabet-deneme)', 'free throw %': 'Serbest atış (%)', 'free throws made-attempted': 'Serbest atış (isabet-deneme)', 'free throw percentage': 'Serbest atış (%)',
  'rebounds': 'Ribaund', 'offensive rebounds': 'Hücum ribaundu', 'defensive rebounds': 'Savunma ribaundu', 'steals': 'Top çalma', 'blocks': 'Blok',
  'turnovers': 'Top kaybı', 'total turnovers': 'Toplam top kaybı', 'team turnovers': 'Takım top kaybı', 'points': 'Sayı', 'points per game': 'Maç başı sayı',
  'rebounds per game': 'Maç başı ribaund', 'assists per game': 'Maç başı asist', 'field goal percentage': 'Saha içi (%)', 'personal fouls': 'Kişisel faul',
  'technical fouls': 'Teknik faul', 'flagrant fouls': 'Sportmenlik dışı faul', 'fast break points': 'Hızlı hücum sayısı', 'points in paint': 'Boyalı alan sayısı',
  'turnover points': 'Top kaybından sayı', 'largest lead': 'En büyük fark', 'lead changes': 'Liderlik değişimi', 'percent led': 'Önde geçen süre (%)',
  'plus/minus': 'Artı/eksi', 'minutes per game': 'Maç başı dakika', 'average minutes': 'Maç başı dakika', 'average points': 'Maç başı sayı',
  'average rebounds': 'Maç başı ribaund', 'average assists': 'Maç başı asist', 'average blocks': 'Maç başı blok', 'average steals': 'Maç başı top çalma',
  'average fouls': 'Maç başı faul', 'average turnovers': 'Maç başı top kaybı',
};
export const trStat = (s) => STAT[String(s || '').toLowerCase().trim()] || s || '';

const POS = {
  Goalkeeper: 'Kaleci', Defender: 'Defans', Midfielder: 'Orta saha', Forward: 'Forvet', Striker: 'Forvet', Substitute: 'Yedek',
  Guard: 'Guard', 'Point Guard': 'Oyun kurucu', 'Shooting Guard': 'Şutör guard', 'Small Forward': 'Kısa forvet', 'Power Forward': 'Uzun forvet', Center: 'Pivot',
};
export const trPos = (pos, isBasket) => (isBasket && pos === 'Forward' ? 'Forvet' : POS[pos]) || pos || '';
