import type { StoryGenre, StoryInput, StoryLength } from '../types';

export const GENRE_LABELS: Record<StoryGenre, string> = {
  masalsi: 'Masalsı',
  gizem: 'Gizem',
  tarihi: 'Tarihi Kurgu',
  bilimkurgu: 'Bilim Kurgu',
  cocuk: 'Çocuk Hikâyesi',
};

export const GENRE_DESCRIPTIONS: Record<StoryGenre, string> = {
  masalsi: 'Büyülü, şiirsel, "bir varmış bir yokmuş" tadında',
  gizem: 'Gerilimli, ipuçlu, sürpriz sonlu',
  tarihi: 'Döneme sadık, atmosferik ve gerçekçi',
  bilimkurgu: 'Gelecek, teknoloji ve büyük sorular',
  cocuk: 'Sıcak, eğlenceli ve öğretici',
};

export const LENGTH_LABELS: Record<StoryLength, string> = {
  kisa: 'Kısa',
  orta: 'Orta',
  uzun: 'Uzun',
};

export const EMPTY_STORY_INPUT: StoryInput = {
  characters: '',
  place: '',
  time: '',
  plot: '',
  genre: 'masalsi',
  length: 'orta',
};

export interface StoryTemplate {
  characters: string;
  place: string;
  time: string;
  plot: string;
}

export const STORY_TEMPLATES: Record<StoryGenre, StoryTemplate[]> = {
  masalsi: [
    {
      characters: 'Küçük bir çoban ve konuşabilen beyaz bir kurt',
      place: 'Bulutların üzerindeki gizli bir krallık',
      time: 'İlkbaharın ilk sabahı',
      plot: 'Güneşin doğmasını sağlayan sihirli taşın kaybolması',
    },
    {
      characters: 'Meraklı bir prenses ve unutkan bir büyücü',
      place: 'Renk değiştiren ağaçlarla dolu bir orman',
      time: 'Dolunay gecesi',
      plot: 'Ormandaki bütün ağaçların yürümeye başlaması',
    },
    {
      characters: 'İyi kalpli bir dev ve minik bir peri',
      place: 'Gökkuşağının sona erdiği vadi',
      time: 'Bir yaz akşamı',
      plot: 'Gökkuşağının bütün renklerini kaybetmesi',
    },
    {
      characters: 'Yoksul bir terzi ve dilekleri gerçekleştiren bir kedi',
      place: 'Dağların arasındaki küçük bir köy',
      time: 'Yüz yıl önce bir kış günü',
      plot: 'Dikilen elbiselerin sahiplerine sihirli güçler vermesi',
    },
    {
      characters: 'Cesur bir balıkçı çocuğu ve deniz perisi',
      place: 'Okyanusun derinliklerindeki kristal saray',
      time: 'Fırtınalı bir gece',
      plot: 'Denizin bütün seslerinin gizemli biçimde kaybolması',
    },
    {
      characters: 'Konuşan bir kaplumbağa ve küçük bir gezgin',
      place: 'Zamanın durduğu büyülü bir ada',
      time: 'Güneşin batmadığı bir gün',
      plot: 'Adadaki saatlerin yeniden çalıştırılması gerekmesi',
    },
    {
      characters: 'Hayalperest bir çocuk ve kanatlı bir at',
      place: 'Gökyüzünde süzülen adalar',
      time: 'Sonbaharın son günü',
      plot: 'Adaları birbirine bağlayan bulut köprülerinin yok olması',
    },
    {
      characters: 'Genç bir bahçıvan ve sihirli bir kelebek',
      place: 'Binbir çeşit çiçeğin yetiştiği saray bahçesi',
      time: 'Baharın başlangıcı',
      plot: 'Çiçeklerin yalnızca geceleri açmaya başlaması',
    },
    {
      characters: 'İki kardeş ve konuşan eski bir ayna',
      place: 'Karlarla kaplı gizemli bir şato',
      time: 'Kışın en soğuk gecesi',
      plot: 'Aynanın unutulmuş bir dünyaya açılan kapıya dönüşmesi',
    },
    {
      characters: 'Küçük bir müzisyen ve şarkı söyleyen bir ejderha',
      place: 'Yankılarla dolu büyülü bir dağ',
      time: 'Ay tutulmasının yaşandığı gece',
      plot: 'Dünyadaki bütün melodilerin tek bir mağarada toplanması',
    },
  ],
  gizem: [
    {
      characters: 'Meraklı iki öğrenci ve yaşlı bir kütüphaneci',
      place: 'Tarihî bir okulun kütüphanesi',
      time: 'Yağmurlu bir cuma akşamı',
      plot: 'Eski bir kitabın sayfalarında gizli mesajların belirmesi',
    },
    {
      characters: 'Genç bir dedektif ve sadık köpeği',
      place: 'Deniz kıyısındaki terk edilmiş bir otel',
      time: 'Yaz tatilinin son haftası',
      plot: 'Yıllardır boş olan bir odanın ışığının yanması',
    },
    {
      characters: 'Üç arkadaş ve emekli bir arkeolog',
      place: "Anadolu'daki eski bir yer altı şehri",
      time: 'Sonbahar tatili',
      plot: 'Duvarlardaki sembollerin her gece değişmesi',
    },
    {
      characters: 'Küçük bir fotoğrafçı ve gizemli bir komşu',
      place: 'Dar sokakları olan tarihî bir mahalle',
      time: 'Sisli bir sabah',
      plot: 'Çekilen fotoğraflarda görünmeyen bir kişinin ortaya çıkması',
    },
    {
      characters: 'İki kardeş ve bir müze görevlisi',
      place: 'Büyük bir tarih müzesi',
      time: 'Müzenin kapalı olduğu bir gece',
      plot: 'Sergilenen eski bir haritanın ortadan kaybolması',
    },
    {
      characters: 'Genç bir gazeteci ve yaşlı bir denizci',
      place: 'Uzak bir adadaki deniz feneri',
      time: 'Fırtınalı bir sonbahar gecesi',
      plot: 'Yıllardır çalışmayan deniz fenerinin sinyal göndermesi',
    },
    {
      characters: 'Bir matematik tutkunu öğrenci ve sınıf arkadaşı',
      place: 'Okulun kullanılmayan bodrum katı',
      time: 'Sınav haftasının ilk günü',
      plot: 'Duvara yazılmış sayıların gizli bir şifre oluşturması',
    },
    {
      characters: 'Meraklı bir postacı ve küçük bir çocuk',
      place: 'Dağların arasında unutulmuş bir kasaba',
      time: 'Kış mevsiminin başlangıcı',
      plot: 'Elli yıl önce gönderilmiş bir mektubun bugün teslim edilmesi',
    },
    {
      characters: 'Genç bir ressam ve sanat galerisi sahibi',
      place: 'Tarihî bir sanat galerisi',
      time: 'Serginin açılış gecesi',
      plot: 'Bir tablonun içindeki manzaranın her saat değişmesi',
    },
    {
      characters: 'Dört arkadaş ve orman bekçisi',
      place: 'Büyük bir gölün çevresindeki orman',
      time: 'Yaz kampının üçüncü gecesi',
      plot: 'Gölün ortasında her gece gizemli bir ışığın belirmesi',
    },
  ],
  tarihi: [
    {
      characters: 'Genç bir haritacı ve deneyimli bir kaptan',
      place: 'Gelibolu Limanı',
      time: '16. yüzyılın başları',
      plot: 'Yeni çizilen bir deniz haritasındaki bilinmeyen adanın araştırılması',
    },
    {
      characters: 'Bir medrese öğrencisi ve yaşlı bir bilim insanı',
      place: 'Selçuklu dönemindeki Konya',
      time: '13. yüzyıl',
      plot: 'Yıldızları incelemek için hazırlanan gözlem aracının kaybolması',
    },
    {
      characters: 'Küçük bir haberci ve köy öğretmeni',
      place: "Anadolu'nun küçük bir köyü",
      time: 'Millî Mücadele yılları',
      plot: 'Önemli bir mektubun komşu kasabaya ulaştırılması gerekmesi',
    },
    {
      characters: 'Genç bir mimar çırağı ve taş ustası',
      place: "İstanbul'daki Süleymaniye Camii inşaatı",
      time: "1550'li yıllar",
      plot: 'İnşaat için hazırlanan önemli bir çizimin zarar görmesi',
    },
    {
      characters: 'Meraklı bir tüccar çocuğu ve kervan rehberi',
      place: 'İpek Yolu üzerindeki bir kervansaray',
      time: '13. yüzyılın sonları',
      plot: 'Kervana ait değerli bir sandığın yanlışlıkla başka bir şehre gönderilmesi',
    },
    {
      characters: 'Genç bir astronom ve yardımcısı',
      place: "Semerkant'taki bir gözlemevi",
      time: '15. yüzyıl',
      plot: 'Gökyüzünde daha önce kaydedilmemiş bir gök olayının gözlemlenmesi',
    },
    {
      characters: 'Bir matbaa çırağı ve kitap meraklısı bir öğrenci',
      place: "İstanbul'daki bir matbaa",
      time: '18. yüzyılın ilk yarısı',
      plot: 'Basılacak kitabın önemli sayfalarının karışması',
    },
    {
      characters: 'Küçük bir öğrenci ve idealist bir öğretmen',
      place: "Anadolu'daki bir köy okulu",
      time: "Cumhuriyet'in ilk yılları",
      plot: 'Köyün ilk kütüphanesinin kurulması için kitap toplanması',
    },
    {
      characters: 'Genç bir çömlek ustası ve gezgin bir tüccar',
      place: 'Antik Efes şehri',
      time: 'Milattan sonra 2. yüzyıl',
      plot: 'Büyük bir şenlik için hazırlanan özel çömleğin kaybolması',
    },
    {
      characters: 'Bir gemi ustasının oğlu ve deneyimli bir denizci',
      place: 'Osmanlı tersanesi',
      time: '16. yüzyıl',
      plot: 'Denize indirilecek yeni geminin önemli bir parçasının yetişmemesi',
    },
  ],
  bilimkurgu: [
    {
      characters: 'Genç bir astronot ve esprili bir robot',
      place: 'Ay yüzeyindeki araştırma üssü',
      time: '2150 yılı',
      plot: "Dünya'dan gelen bütün iletişim sinyallerinin kesilmesi",
    },
    {
      characters: 'İki öğrenci ve deneysel bir yapay zekâ',
      place: 'Geleceğin akıllı okulu',
      time: '2085 yılı',
      plot: 'Okulun yapay zekâsının bilinmeyen bir gezegenden mesaj alması',
    },
    {
      characters: 'Bir mühendis ve minik keşif robotu',
      place: "Mars'taki yer altı laboratuvarı",
      time: '2240 yılı',
      plot: 'Gezegenin altında bilinmeyen bir yaşam belirtisinin bulunması',
    },
    {
      characters: 'Genç bir mucit ve konuşan bilgisayarı',
      place: 'Teknolojiyle donatılmış bir atölye',
      time: '2075 yılı',
      plot: 'İcat edilen zaman makinesinin geleceğe ait bir nesne getirmesi',
    },
    {
      characters: 'Bir uzay pilotu ve meraklı bir uzaylı çocuk',
      place: "Samanyolu'nun uzak bir gezegeni",
      time: '2500 yılı',
      plot: 'Gezegenin enerji kaynağının beklenmedik biçimde tükenmesi',
    },
    {
      characters: 'Deniz biyoloğu bir çocuk ve su altı robotu',
      place: 'Okyanusun dibindeki araştırma şehri',
      time: '2120 yılı',
      plot: 'Derinliklerde bilinmeyen bir medeniyete ait yapının keşfedilmesi',
    },
    {
      characters: 'Bir yazılımcı öğrenci ve hologram arkadaşları',
      place: 'Tamamen dijital bir şehir',
      time: '2090 yılı',
      plot: 'Sanal dünyadaki nesnelerin gerçek dünyada görünmeye başlaması',
    },
    {
      characters: 'Genç bir botanikçi ve tarım robotu',
      place: 'Uzayda yörüngede dönen dev bir sera',
      time: '2300 yılı',
      plot: 'Bitkilerin yer çekimsiz ortamda beklenmedik özellikler kazanması',
    },
    {
      characters: 'Üç kardeş ve akıllı bir uçan araç',
      place: 'Gökyüzüne kurulmuş bir şehir',
      time: '2180 yılı',
      plot: 'Şehrin havada kalmasını sağlayan sistemin arızalanması',
    },
    {
      characters: 'Küçük bir bilim insanı ve şekil değiştiren robot',
      place: 'Geleceğin bilim ve teknoloji merkezi',
      time: '2060 yılı',
      plot: 'Robotun daha önce hiç görülmemiş bir madde keşfetmesi',
    },
  ],
  cocuk: [
    {
      characters: 'Utangaç bir öğrenci ve yardımsever sınıf arkadaşı',
      place: 'Küçük bir ilkokul',
      time: 'Okulun ilk günü',
      plot: 'Yeni öğrencinin sınıfa uyum sağlamakta zorlanması',
    },
    {
      characters: 'İki kardeş ve yaralı bir serçe',
      place: 'Mahalledeki büyük park',
      time: 'Güneşli bir pazar sabahı',
      plot: 'Yaralı serçenin yeniden uçabilmesi için yardım edilmesi',
    },
    {
      characters: 'Dört arkadaş ve çevreye duyarlı bir öğretmen',
      place: 'Okulun bahçesi',
      time: 'Dünya Çevre Günü',
      plot: 'Atıklarla dolu bahçenin ortak çalışmayla güzelleştirilmesi',
    },
    {
      characters: 'Sabırsız bir tavşan ve çalışkan bir karınca',
      place: 'Çiçeklerle dolu bir orman',
      time: 'Yaz mevsiminin başlangıcı',
      plot: 'Kış hazırlıklarının zamanında tamamlanması gerekmesi',
    },
    {
      characters: 'Meraklı bir çocuk ve deneyimli dedesi',
      place: 'Köydeki küçük bir sebze bahçesi',
      time: 'Yaz tatili',
      plot: 'Çocuğun kendi yetiştirdiği sebzelerle bir yemek hazırlamak istemesi',
    },
    {
      characters: 'Futbol oynamayı seven iki arkadaş',
      place: 'Mahallenin futbol sahası',
      time: 'Okul çıkışında bir öğleden sonra',
      plot: 'Arkadaşların maç sırasında yaşadıkları anlaşmazlığı çözmeye çalışması',
    },
    {
      characters: 'Kitap okumayı sevmeyen bir öğrenci ve kütüphaneci',
      place: 'Şehir kütüphanesi',
      time: 'Bir hafta sonu',
      plot: 'Öğrencinin ilgisini çeken bir kitabın onu okumaya teşvik etmesi',
    },
    {
      characters: 'Küçük bir sincap ve yardımsever bir kirpi',
      place: 'Meşe ağaçlarıyla dolu bir orman',
      time: 'Sonbaharın son haftası',
      plot: 'Sincabın kış için biriktirdiği yiyeceklerin kaybolması',
    },
    {
      characters: 'Bilime meraklı üç öğrenci ve fen bilimleri öğretmeni',
      place: 'Okulun bilim laboratuvarı',
      time: 'Bilim şenliğinden bir gün önce',
      plot: 'Hazırlanan deneyin başarısız olması ve öğrencilerin yeni bir çözüm araması',
    },
    {
      characters: 'Küçük bir kız ve mahalledeki yaşlı komşusu',
      place: 'Çiçeklerle süslenmiş bir mahalle',
      time: 'Bayram sabahı',
      plot: 'Yalnız yaşayan komşunun bayramını güzelleştirmek için sürpriz hazırlanması',
    },
  ],
};
