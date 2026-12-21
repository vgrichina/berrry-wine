'use strict';

// Independent original ZIP inventory, pinned from retained source, not APPS.
// Pure contract/byte checks: no filesystem/media/run-artifact dependency.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const id = 'bermuda_original_1996_demo_installer';
const root = 'binaries/candidates/bermuda-original-demo/';
const guest = 'C:\\JOYDEMOS\\BERMUDA';
const ARCHIVE_SHA = '13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d';
// Rows: exact member name, declared size, CRC32, actual SHA256, external attrs.
// Directory declared sizes are historical metadata; actual streams are empty.
const CATALOG = [
  ["00/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["00/SCR.MOV",681,"d657e1d8","e4c5dd385ca4f1161f272ee29149df84ed257b4e6734a64a7c9c68d6b210ff8b",33],
  ["00/SCR.SPR",42,"778b16ef","f8af2f6683ac86a2a653d877551ac958f77e671ef7cdf97a80874a150e6a97ab",33],
  ["01/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["01/EXTRA.MOV",897,"679f51de","a4e36d0aa916f298bf7548868b754e4a554352a07bee17956af38b2a5b386b05",33],
  ["01/EXTRA.SPR",216126,"2303f5f8","dd642882ccfa57f95df91084661cfc50ac6b52233c01f160daf328ea894e2b78",33],
  ["01/GIRL.MOV",1185,"da7577dc","a5b74ffbf40614bca58b4e3f7c0909661024f6d4633fcf5f53f376ef2fd27560",33],
  ["01/GIRL.SPR",144736,"f45df7d9","16f746268a9c8797044232536da369da51bd542269f4e29627080f59a11ab19d",33],
  ["01/KNIFE.SPR",564,"20a4dc8b","bcf07b1bef2c933ed382be813ffba2ea8e4def8a4e4eee87b72cd335ceb4d263",33],
  ["01/PRIEST.MOV",263,"59a97af7","5d5686217935af408a298118b20acc8e6d72c8fb486e3555f1f0e43f65844059",33],
  ["01/PRIEST.SPR",128306,"4cf45cc1","3436c95975dd8f8aacaac4d2c966302c7603db1b23e3d21dfb90146ec0bee046",33],
  ["01/PTER.MOV",150,"26db0f9f","d2ba3ac907f590a0682cdc40c46b92eb2ab88b24a6c31543b2487d15d47b1a34",33],
  ["01/PTER.SPR",1878,"1e27bfce","f3aaade3c9cac5f2681138c0b28fc5482d736bb91b95c11a99eff7dba2027521",33],
  ["01/VIEW.MOV",86,"f8bab115","841784449d76179056c6d50e03b00f400bc8b33dcda53b6c765780e17bc6e2c6",33],
  ["01/VIEW.SPR",1488,"7093a08f","a49aadb79420234d2a138fe7e8f0d144585e7b6e22f46efafb487e273681cc85",33],
  ["02/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["02/BOX.MOV",671,"815a623c","1c45a7ecf3ef2b7bca1cf86d2b766334f9ffdcd5d8ebe58b96a4cfa7292a3bb8",33],
  ["02/BOX.SPR",16190,"28ed6fe4","0dafe05f3c62296e13d4eb565b79fa116f77c9802350ea0fa232cb1a258f7dc8",33],
  ["02/EXTRA.MOV",679,"fabcbbeb","7ddfa045e5de329584a9d8b8b27f3192aa155e39045ba07d651a61242238e573",33],
  ["02/EXTRA.SPR",69260,"c632a39a","36abc5bc36f0c2a31bdfb2590a86a85db0f2ac160a5fb9dabfb279d74853cde2",33],
  ["02/GIRL.MOV",1523,"4a2b3139","f574a8e8a63684c917f81d7ed1a483846c95cd342d1f7a65da1903109a9864b2",33],
  ["02/GIRL.SPR",59740,"f40e7818","8a14ac38ea41ebb972b5377ba628b7a4d64edf4ab19d2ca438d5e60a9eae470f",33],
  ["02/MONSTER.MOV",7093,"d867dafc","5debd53a4e38e6f2e43c4ea56e95b24cd4e0c240920ca47d0b8f881ffa773ab0",33],
  ["02/MONSTER.SPR",164044,"e73d994a","c053159f5f82e6620d2fc633c305f97ff67d716c0e946d02c7add4dae023cd4b",33],
  ["02/SCR.MOV",61,"6f4137bc","b77519571924cc13df9340d9a31fb047b258e3893e8f5e3f484df7db7faea8bf",33],
  ["02/SCR.SPR",9738,"cf1af985","2cc1e13ca9eec4d5979ef98d27a98d2099e699c94d688d30e1595746dd74a76c",33],
  ["02/VIEW.MOV",87,"8fa2cc13","15d9652820186ff07a3afebba4a894a759904155f1a13efd453252d2304bf14d",33],
  ["02/VIEW.SPR",1456,"0848b2eb","b31f1f53484603dd0bbcd3d1d211126cc4905f2760d0a57b271471490fc7cd78",33],
  ["03/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["03/ACRO.MOV",4533,"9f8029a3","9d933061a95a089d151be25306de068cd8b0ca22fcc5a7919a0ad5080bf359f8",33],
  ["03/ACRO.SPR",1492438,"690b823d","b1104c84ca739f6f7f63007630ae9b2a8d965342d25385899664d2758543fb6f",33],
  ["03/FOOD.MOV",296,"85b71083","04ff922a28552d01002de2462d453a616ca7aefdb5fdfecc3999d5d82353fee5",33],
  ["03/FOOD.SPR",1674,"39a207ab","23ebd476261a76e4dde0a6e80d2e4a9a4c83da9342fc3e9b08ca3ced7ccc3cbc",33],
  ["04/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["04/CROC.MOV",1658,"774806ea","e7c8cb558fcdd2a13ac9349b5863c5c68d2d382f1f8264521937a640e6db1439",33],
  ["04/CROC.SPR",587418,"3105ac86","b16dd55e93fdd7c305162650095eea022ef2680edab0f590f31615137db029dc",33],
  ["04/RAMFOR.MOV",2406,"47e14573","2cdd43e0e1f5c5c853d00f242e7f503bdfbe67ff49a571520c67736195a5cffd",33],
  ["04/RAMFOR.SPR",114834,"ffef15b7","c7bbb4c6359e0884d7a05eee4bb41251d5e753664f0e64dcd1051f8f764791d3",33],
  ["04/WATER.MOV",207,"7549ea8d","2fd9e93f2e4d7360c5ad06d7bbf4c1d4085a8d1a97342ff735e69b498a97d1b7",33],
  ["04/WATER.SPR",90678,"f901147f","c6d9aba0435c9b9d1afa36787a20fd237aec4368d2ef4cb35e2f60041b7f434d",33],
  ["08/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["08/ALS.MOV",4331,"64d676fe","d457b1a628e85f6922072e66825982d8338c205061930f302ed4f06a1d33a535",33],
  ["08/ALS.SPR",946950,"a78f8df4","3b865f1eac72c6ab56727e823ec0374e8a8bebdb8cb00958dcf64a96d122ddcd",33],
  ["08/LIFT.MOV",1280,"5d2efb04","09ab6581333edd87d40092d4f9951d3d7c563ca929e7e47ba2ae96d0a9493b14",33],
  ["08/LIFT.SPR",3850,"1c5127ee","d122d41ec20bc8084ba34ec94037b96c20372d6e3aeccaec319f96f494f28c01",33],
  ["08/SCREEN.MOV",65,"f6b3a002","809cc02f9786619e0756851446585a6c354cfc427cda1f8730a468278a03e40b",33],
  ["08/SCREEN.SPR",11018,"2eb64195","db8c71620b46449bbaf68bc6cbebba1855dd6f9d23ebcfc08aff69b53da112b7",33],
  ["08/VIEW.MOV",57,"b5666ab5","d41a8b0bd46ca6af18ca16cdee53cfdc731ed6b18306a58ce092c04ee2482a8d",33],
  ["08/VIEW.SPR",826,"13f45229","aad7253569ef86ee331ab423e9952b43089dceef555d365f65d6fcb624cd0310",33],
  ["09/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["09/TOR.MOV",2083,"bf8958bf","1e6634137f860323ace76c1d54e3c7897e58df5e7c8c426ff377c96a01e0218c",33],
  ["09/TOR.SPR",1025366,"b42ec3fb","7b251b772b08505ebf701ff2739bd444118fcacacf0322f938f122a9923ed661",33],
  ["16/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["16/BIRD.MOV",3328,"252240de","2a2d3e4208fd4a3654c4eadf4af201d6f2ff8d7a75847b49d9820fd7f29ac79e",33],
  ["16/BIRD.SPR",136096,"1540a7ab","0f0149aba79a75b8310e0b951faf50985cda22e77d794731f519ee244d3a7a8e",33],
  ["16/BRIDGE.MOV",3299,"db3c3830","3e7394f91cb240b3f5a1f2b53debf16a34c39ff1ec313a273b358e79b2287382",33],
  ["16/BRIDGE.SPR",18580,"90aa329d","5b338314c35fb4925fff3561cdcde71cf3b2a0781b5dd441bb1b48c7fa163b2e",33],
  ["16/EXTRA.MOV",1929,"d58aff16","344beea3064e2330d949aae89b11df26ef5a3bd3a62b2f8da6e137bcf029e5f3",33],
  ["16/EXTRA.SPR",105880,"87050d65","7a54da12192d2f17d6809ab0d058f049bdf767717516a502bb77764f75e21bd6",33],
  ["22/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["22/DIM.MOV",2645,"5c9cc395","bc8f78f8b403b4b9f2e90128b358d9edba8ba872a0943d804634686c6b57a681",33],
  ["22/DIM.SPR",238140,"20393466","8553a7f91e9fcb3982e422199f46eaa5c282c98022cfc7c12267370028002d26",33],
  ["22/FAR.MOV",351,"622e78cc","805df79bb6232d7498e6372673c4d88e10b0bdbb05754a95d002824cface4f27",33],
  ["22/FAR.SPR",200320,"dcdfd0e1","c7890d6dc531c05bdb48856f5145ceaa245d8f2320ecbe20b51dbfefbf2be122",33],
  ["24/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["24/GIRL.MOV",89,"3b5e413b","487cbbee071bffd4b9caddc2e24ae438e4a6768e6049eb2da7f208fc441e2bf5",33],
  ["24/GIRL.SPR",16806,"8d692f48","91b5bdd018a7eedb267d7f35502855487e933b491900cb5899e518e6a786e4ad",33],
  ["24/PTR.MOV",2196,"b0ffef29","71e24ef08506bd934ae8908a7cbe09a907e7e2f5e8a830f985d2166e6b62fe65",33],
  ["24/PTR.SPR",1250814,"e1d86573","63768e522218a8c90f9835121db3cc5150f3f04f1f869b71115e2deeeeb2a1e7",33],
  ["24/SCR.MOV",60,"db5323ce","89ae147271f6944651d38d4cb221a3e1c77ac2cc402ba97fdf904ccd3322998c",33],
  ["24/SCR.SPR",1898,"c63479ab","4d7e34e0754d63c9966a2ec133fdf16aed11c594d08469f5ca96a7a364178539",33],
  ["25/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["25/EXTRA.MOV",557,"48c2df1a","f21857913324a147661c9fb681d89dea8772b8e999cc3ef2c1484859e29fb844",33],
  ["25/EXTRA.SPR",215126,"94f820eb","e508758729f05101a749eff8c4c6624cdc74e35ef09782f8d580265493b5dc36",33],
  ["25/GIRL.MOV",606,"47194a25","eddc8aded681e4a65d62172dadcce401affc08d274fbb61557569fe714b24c78",33],
  ["25/GIRL.SPR",244406,"a3b0abbb","3d3e50b37718a8aa213bdb50682c9fa497943ce4634338c345129de31b9a29ad",33],
  ["25/LIANA.MOV",1561,"67f7ba34","63ec7abf41fee64b20974ce969b3eb56974d2c923cc03fc488ec6bfa6b819b5f",33],
  ["25/LIANA.SPR",49362,"563373f3","ff8ff7ca7330ba6ddbb880e798dd1c259625f67fa274c7acc8121cf7b436da80",33],
  ["25/RAFT.MOV",447,"dd8d2cb2","c2bb1fbd2c2239cded61acea095f8e693c219294c191fb835eaca663ce066b1c",33],
  ["25/RAFT.SPR",25526,"5b6e8037","c767d7f50169bfc597ad9748be3bf882e96472af0e7ee3e0a54c50fe900c078d",33],
  ["25/VIEW.MOV",57,"b5666ab5","d41a8b0bd46ca6af18ca16cdee53cfdc731ed6b18306a58ce092c04ee2482a8d",33],
  ["25/VIEW.SPR",730,"3ff0744c","56eaadb56c8bf4327921103454ab17d4129545df9bcbd11dee607866fd68ad57",33],
  ["25/WAV.MOV",643,"d3b46f36","821be3f02fa0f2936e0f285892fd46de71e6be6406ee331f1da58610f3ea001a",33],
  ["25/WAV.SPR",203090,"da86ee90","dcfe097178c9ec4706901f1216dc69c2b3f0d72a3c812d46cb92aa3df7080045",33],
  ["26/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["26/FIRE.MOV",1460,"dc19bed7","59a5a8cde7cd536f6400eea3f048c1f64a8a0a3ecf63b3c2ebeb7076f59675d3",33],
  ["26/FIRE.SPR",4418,"ac14e03e","2d0aad902c2caf2478c515a0ecc45ba3cc69a2f43c8bcb27e76c228cb17b6480",33],
  ["26/IODA.MOV",365,"d087ca71","99c688117fafd4126e2304609fae4b6d3d038ae07969e8dee1d3e3b0aa91d88b",33],
  ["26/IODA.SPR",75022,"617987be","06638d1161de875f4f5f5d5213818b1291471a0ed718294da25f3367b7926d2b",33],
  ["26/VIEW.MOV",151,"2212550d","a1bac644d0a7ac1068703f93259b89c96733cc9f8b94c49aa016d9e1f854d959",33],
  ["26/VIEW.SPR",1814,"6e623475","34cc9af81b7a87026dc0cfa68b789c29ff2c98fc6b22c9bdc63033db270f56de",33],
  ["26/WAV.MOV",397,"8ffca561","7b059c522997e0e795c7870b2a2b900dd4bb78a58df4d60951e14450d75c9c9a",33],
  ["26/WAV.SPR",146758,"4866f203","f02703e5556ba473e34b4cf41c65069f02dbd57c70d30c929c02f4dbdec06aa6",33],
  ["BERMUDA.EXE",113664,"e561a26a","3fd890b834ea94a2d34fceee54e17907f8ac0c4754034852735a19fce8ac78b7",33],
  ["BERMUDA.SPR",8762,"cd3886f8","2bd7e165575893353c012290e3f7619893d67981821cd9acdd22b3bd79aab85e",33],
  ["BERMUDA.WGP",7710,"89f248f5","c08970e8664ae7ec631ebf65d054a9844427fd24dfe644fabcfded44de17fdd2",33],
  ["CAVE1/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["CAVE1/BAT.SPR",42746,"4881a3ad","4cb6fb973b94bcd607bd2dc94c2d6eee310b1523dba9fe95c06b25d16f6be3e7",33],
  ["CAVE1/BAT1.MOV",3007,"71e04b49","60548c43a2478eb851aabdbf118bd3064a95b18babbd5e27cd616a6fff4c0c04",33],
  ["CAVE1/GOL.MOV",5399,"d7925936","3e67830ff780d2d777417378295e2fc4a9012a1f6e38d25bb4ec1edf9e444980",33],
  ["CAVE1/GOL.SPR",402864,"e3df1180","df33fb0ff3ff1fe702f77787c29ca1bbb028f79b3aea9cf572eb5b0a3da0ebc8",33],
  ["GIRL/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["GIRL/GIRL.MOV",12504,"62fb93b9","c823ff455654c3a1b015594f76e4d91387d31c7ad31d8f4400f20e61588b606a",33],
  ["GIRL/GIRL.SPR",282100,"b601316c","f26ad17ee9ff1e29755281e8fdc6a4fd1f5730c2f683cfe02cfc3fc6deed45e6",33],
  ["INSTALL.EXE",494000,"68d44e80","ee743cca4713b46dc57952f9ace68a53434472e3934cb32e25f6c87703667373",33],
  ["JACK/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["JACK/EXTRA.MOV",4793,"4e528097","ce9c0640c0be9b515fead276a9eca0d2c7d675e4e4c5b5a40c84208f0b175d30",33],
  ["JACK/EXTRA.SPR",323070,"2727c103","e60b46fd680f48885d85145cefc499fd5dfb79d34539d74797a6c595e24631c6",33],
  ["JACK/FIRE.MOV",1899,"00927f4a","504dff1a544a02f9c333da6d90847d26a30fe3a59d3fef9ab6bd2657c89617f5",33],
  ["JACK/FIRE.SPR",8568,"05e580a2","5325a6eac2ae203785d04560d6d8816b99c3c4f217cb48753109c67bcf2d6c78",33],
  ["JACK/JACK.MOV",15932,"46478068","3ebe56eea7c9659e97fc847b472012a790c43df940393fd1c252264b4515dfdb",33],
  ["JACK/JACK.SPR",530400,"5f530e4e","a59107939c89bba5148516c9e05c6e3b4ccee60b93ede060ca96c4397cd9de79",33],
  ["JACK/JACK_G.MOV",11773,"ac0b0c93","28f32c4e5baf5857abab22dea088d608ec8d6eaf6c6edde7186915e48f988576",33],
  ["JACK/JACK_G.SPR",253290,"70f38796","15432eece3db72ec3bb2f82ac4b45e9efa6978a7c8320846d04b2ccb9f8feeb5",33],
  ["LAB01/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["LAB01/BLOCK.MOV",5909,"74a372b2","8648321994b4e411b3b44ec16c95d33b9222f42464fc5330a66e5c143eb5d759",33],
  ["LAB01/BLOCK.SPR",447608,"6900bb93","83e4043f2ad900f53e5705a368f3bafa0696dc13fd003cd906ec67bb214d67a4",33],
  ["LAB01/LIFT11.MOV",913,"a4759522","c3c9a94ac726b71ae1c3e8a34b72c31dddb8020c002b235514cbc0f0a0a40263",33],
  ["LAB01/LIFT11.SPR",7546,"5ce3cdde","b5d83a43401f5b31ee61d1f4ba552cb26f87751d546d56054dd587c80d850dbf",33],
  ["LAB01/MKR.MOV",2953,"7a0bdff6","2fb436903f873bda109655e4736be64fe070773033e7a2471bff46fb617f3335",33],
  ["LAB01/MKR.SPR",66864,"5610ae2f","4a09379371463bf4ac36e80fbc52d18bb63f9b2c9af4d1796c662840a6ba17be",33],
  ["LAB01/VIEW.MOV",57,"b5666ab5","d41a8b0bd46ca6af18ca16cdee53cfdc731ed6b18306a58ce092c04ee2482a8d",33],
  ["LAB01/VIEW.SPR",826,"13f45229","aad7253569ef86ee331ab423e9952b43089dceef555d365f65d6fcb624cd0310",33],
  ["LAB01/WAT08.MOV",1044,"48ad1ada","39ac522d0e8765e11c0cd413086bd7a64a39993854ac0134d582144dad142bdc",33],
  ["LAB01/WAT08.SPR",121670,"3aa48655","352bdb49e2d0367e954f36d5b5614eec1133a14ac1cf789845a5105d19f97b1a",33],
  ["LAB01/WAT11.MOV",1044,"4d849bfb","0b962e2a2ff5183c90ff9eb31a2e8457207f7c0bddf2ad22c8920e3cefc96cb2",33],
  ["LAB01/WAT11.SPR",116262,"7ca504bb","a9035d3b7ab96c51c093c20013b74e64c8526a1925dd1fe0572413faca40d3cd",33],
  ["LAB02/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["LAB02/FLY.MOV",230,"c42329d5","a288337c3059b3d7c8c7c0a88359e58c1d4d3659b1b31604a37e4340b6722031",33],
  ["LAB02/FLY.SPR",58240,"b49ad5e0","f2c152e3de96f763036d2468b7ca8236fe747b3e294a64bee4dbed04868b2cf7",33],
  ["LAB02/WORM.MOV",316,"9840a4bd","aaaacddafcf5d4e3022b605d9f35d8896bb52c30c0e5bf9ae2c024664ac8875d",33],
  ["LAB02/WORM.SPR",11506,"aade15d9","ab76a486ff40c2e86ff0d5714ac4091eaf05679c4b93767a9ca08e681e73af0d",33],
  ["MIDI/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["MIDI/MUSIK.MID",101259,"224553c0","26537cadaf2c458833ad710ba75e8c51b7575dff9fc50f075eb58ae1c13d2508",33],
  ["MIDI/MUSIKA.MID",67984,"8d96396a","45f76d7f9d735d32d820718299555ab6f6827b820868ae20bb0b1863098c42df",33],
  ["MIDI/TITLE.MID",19533,"daf6eb96","bce47459ef625736945b60a2d248a6d19d3162aecc4e91ca80322c199f4a6aee",33],
  ["SCN/",4096,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["SCN/-00.SCN",253,"f02c5e71","4e98a212d55f5dffd956812a1027b02c7f71c3894914f043bd00321863cf265e",33],
  ["SCN/-01.SCN",2088,"d8ce0250","bad1587ffada1c2591a651fd7bf4941811e0a3b5190a177d43b566b3a5bf86b3",33],
  ["SCN/-02.SCN",1326,"7626dfb8","dd5579f7ad6c3cd80f3ce5ac7eda85c1c421ae24a799a479e793fde116d14845",33],
  ["SCN/-03.SCN",3037,"c86da88b","2755baeee9ee02ddf7b4ed64c3452a485f63ba086a9f459e6efe86eb72f5dd3d",33],
  ["SCN/-04.SCN",1746,"a7262997","b8a0dd9c2351b1dc2f7e37ffc4d51f3b3c181b50118f8570e58e87b9044ec4bb",33],
  ["SCN/-08.SCN",1754,"0472644a","474bd2361883b65b9cdc1b84797acfebda7bd700d69e380c73f991a90ae4725c",33],
  ["SCN/-09.SCN",1813,"91f5d740","a1309d794d33804b62f86c2b26201841030018d0ba5e9feeeec0f0e9368cac4c",33],
  ["SCN/-16.SCN",1352,"80d2fed6","f0cc0bbc40356c4df5d09cf79b379ce5a08bef4ffed61a245c887856d1b40f34",33],
  ["SCN/-22.SCN",1630,"33889848","a6019502d26a949e9349686f5f3ca897ce6376e607dada69354e1ebd9ec95cc9",33],
  ["SCN/-24.SCN",1551,"7390f91b","7f5b227a34f3eb4a29e147c5311c4eecd3fcacb9b47fc49341e55005d93676c2",33],
  ["SCN/-25.SCN",1805,"37edd071","c58a6b13295c22b4335c63a3555244209f1ef06dcac4547b00a18100c8f741ba",33],
  ["SCN/-26.SCN",2159,"75fe244f","717addf598bd6f936b5993001cb115af9e80dceeaf91d80616651f3620a0bdaf",33],
  ["SCN/A01.SCN",228,"5b198ce8","c9624c97582b27ad041cce3848da045e66a18f68b7a60ca283cd221f0a9da969",33],
  ["SCN/A02.SCN",228,"a228d15d","6ae41f0f959f5c72b9d82747bc3e0687e5bc1bbb5430fb328c9dc9485068059f",33],
  ["SCN/A03.SCN",228,"7c8a0aab","05a61cd40c2fcf8436cc106627a8dff1ba507c90554cb7c1b0c01cbb4633076b",33],
  ["SCN/A08.KBR",14080,"4dfaf44b","b24f24c4d7436f5524aec7f002a52decada0a25fc95e1f4f8fecf24c9a2b7e93",33],
  ["SCN/A08.SAV",6852,"a8d914b3","4eeea848738451ceb6ba3dd6935bd0e9e422f230dd841885a7a3e07ebe071fab",33],
  ["SCN/A09.KBR",42240,"dadb9d8f","e7ee27f5968fe0eeb21c084c24b22681ac4a9b40eb5f75e74bb85992895a2180",33],
  ["SCN/A09.SAV",6640,"b732a5fe","94c859f8a9ed97931e0a9460ac763fd2b3ac733d9aba3d159afef966a4ff3d92",33],
  ["SCN/A16.KBR",91008,"7f91e9aa","cd6e496a31f6454f7fd481cb99a6f3f9bed319fc1cd7e35d072a6cc6b08bcd99",33],
  ["SCN/A16.SAV",7700,"c703c4fa","afb34ff5b0d9b744ed64af2c6a92da3500f86521314958a598cc83961391889f",33],
  ["SCN/A22.KBR",31232,"bfb18e62","c5671f54ad92f8cd54496d063a1c090ed836374b4c247c5cd9c87903f7e68f31",33],
  ["SCN/A22.SAV",7556,"9171d4b4","2e860820fcd09300eb7b631b26c6921954e304a6802ba57a433d12dfd9259c55",33],
  ["SCN/A24.KBR",44928,"66cbfe9d","94d1c0182c1fdea60cdaf11b8739f04496c773a57b8daffb2b1aa977a455b872",33],
  ["SCN/A24.SAV",7344,"dcba4b93","ac4f22c33f0595851b42bff242b412a4e53c9cbaede1e41c1a9b3c72c7b1d2ce",33],
  ["SCN/A25.KBR",103552,"71c782d8","067a1276615c0a873c46a29c2ebc5015a1dbaf43bdf4cdb3e3c88db6c03f6de3",33],
  ["SCN/A25.SAV",7874,"8c4df701","1e99fea359897c2d9b8d3c8f8e3326192e7bb08de0c495f7b53511d640f33f53",33],
  ["SCN/A26.KBR",68480,"c92faffc","cc3362ee027cafeac45c44bef88df0e663c05dfe80f2fef542fa48c042c246cd",33],
  ["SCN/A26.SAV",7382,"2e22edc0","e457d1152c4c84a10c3e916cb7fa63abbe424dd766a7c0cce367f7ae8a496cb6",33],
  ["SCN/B08.KBR",54528,"611d4940","299ff92af3a6fca569c3461c3893b2bcbe04d3c17f452860943a422e0c99d9fe",33],
  ["SCN/B08.SAV",6855,"e3df88f3","323972aaa91f7e53eac93928405d0aa49e89240fd5525e324f5b31c6b2354426",33],
  ["SCN/BERMUDA.EXE",113664,"e561a26a","3fd890b834ea94a2d34fceee54e17907f8ac0c4754034852735a19fce8ac78b7",33],
  ["SCN/BERMUDA.SPR",8762,"cd3886f8","2bd7e165575893353c012290e3f7619893d67981821cd9acdd22b3bd79aab85e",33],
  ["SCN/BERMUDA.WGP",7710,"89f248f5","c08970e8664ae7ec631ebf65d054a9844427fd24dfe644fabcfded44de17fdd2",33],
  ["SCN/C1_12.SCN",2028,"5620780e","665a52fa140ab7a80acc7c579da8504f96529be23a5e3022f6d1ea2aebb99413",33],
  ["SCN/CAVE.KBR",56704,"51a28f43","9d50829a44cbd7d85b512d1455304b2e3fbc36f7aa04ad88189c89908fa16e98",33],
  ["SCN/CAVE.SAV",7278,"d67372fc","231536b3ad4618c42c1b6c18a4da3f7df71fd23dab07fedff0314c0a20198cbc",33],
  ["SCN/LAB01.KBR",15744,"f1e7f68c","437d543d74dfe5808073895ac73f1d2c59f366ab566e762658520a166588f8d6",33],
  ["SCN/LAB01.SAV",6749,"acd1e2b8","1826521ed0559ec1406f336c3d7a283e8a6ab042f37b291c1feda681c5050665",33],
  ["SCN/LAB01_02.SCN",2235,"2355d410","b995da33e350f248359b6fe7333012a82766e982fe263adfe9a138922a224d48",33],
  ["SCN/LAB01_08.SCN",676,"dd07fe7d","63e52fe4e3762b0b074d05fe236f02efbbf365547fb3c63b772a235868ebc4d1",33],
  ["SCN/LAB01_09.SCN",993,"e83c8f88","7d17723739c39129e831320b2bd9d8ff38df5f730b07de73875caca1e76fca7e",33],
  ["SCN/LAB01_10.SCN",948,"2e25b111","a13734ea67fc9e572372df3f5cff4430b877c40348ab4bcc2a7719d76c422886",33],
  ["SCN/LAB01_11.SCN",1223,"77290677","d27d9997b366d72e7312524a877cd4b6632f8875f81cdf991b517b8286448751",33],
  ["SCN/LAB02.KBR",34688,"cdf3f9fc","c52836b9053db6b1613f41d9550cf79488a583ff524375d92285cde7ff7fd649",33],
  ["SCN/LAB02.SAV",7175,"03b3a862","3e8b0924325d5a82f55cb34636a6e618de28e3676077646039310c13f8b1506b",33],
  ["SCN/LAB03.KBR",16256,"e3cff9d4","41acfbc3af39f1d8c5fa40ea48d676a0f0de7d94cf2146eafbc22719f9753ce1",33],
  ["SCN/LAB03.SAV",6539,"7290dc88","883ff5aa51ccfad5edcc3e21be7d8e47f19093230ed8d741d90386f21db26c4e",33],
  ["SCN/LAB04.KBR",38144,"774f14e4","f042c10655674fc00007fd8b020b7cc5f4aed84107befb28d38ec13e4358719f",33],
  ["SCN/LAB04.SAV",6857,"2b186386","e14c603fd5f5b9ee17803827356b8fa969881221e8d14a961027697cc30259ea",33],
  ["SCN/LAB05.KBR",13952,"0f9ccc7e","a0a89adc92b70b67b8683d3553629c4626b457df5fe948c178da9bdd1af60f02",33],
  ["SCN/LAB05.SAV",6857,"49d067eb","927f10f62ec4695f19c67ce42eda2e2eb5e02ee1f44999d7673d9b04663b6fb9",33],
  ["SCN/LAB06.KBR",26112,"61b796ad","a1307acb0c70507703d16a1b759a6092c2631f6d05a29d90ee0bf837d44d81a9",33],
  ["SCN/LAB06.SAV",6751,"d3d0e866","b28798270b756665e33107566172446e6d4231344fc8034daea3754940d09909",33],
  ["SCN/TELE01.SCN",2268,"cd6df4fe","a4c9ccb2c3280d37a5517bfc260e62c8ecdc6db2b358a9e7b8a801c2eccb013a",33],
  ["SCN/TELE02.SCN",1787,"c9dc14a3","318283984ddf3385bd9df4b801d80649525646c5545bd959c9ddc88f3faaf6cc",33],
  ["WAV/",4096,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["WAV/ACRO1.WAV",22297,"bc42aa4c","c826555bde4de32dc1dc818c7229af60fb8da07358839bd9a32c780e1b79a4be",33],
  ["WAV/ACRO2.WAV",26356,"88e5c557","25fbf18a1f78552cc15f9c46e5323a882d27b7a68d6f7e53bec17793a537b5b1",33],
  ["WAV/ACRO3.WAV",13414,"59eea6d9","efb616de247c2cde5ec21221c2d0410c4eb1d74fd07593ba6cbe00c90b226063",33],
  ["WAV/ACRO4.WAV",8954,"fc8245db","43a825a5d8e8f95880e230bc2a25fb2c464b9a0e13dd519f6d4293176724d8fd",33],
  ["WAV/ACRO5.WAV",12353,"ff91022a","892fae0f021db8165b36c80c619ae65acdc1d57bce91b2452e04ed26752f8993",33],
  ["WAV/BIRD1.WAV",7904,"a5a8f958","51b9bb137163184ad7f39534faa4a8fe14b8696194d4e8bd8ec5bb0979d058e2",33],
  ["WAV/BIRD2.WAV",11170,"b1aefc71","02b32508665ee2871b7f210e1771f97eae457690453c2485d00506f8fc4418e8",33],
  ["WAV/BIRD3.WAV",10626,"22197ad5","bbf6c245d36de4b9bd806b1c98cd04127955e1308e6da7d3656ba975ec060832",33],
  ["WAV/BOX.WAV",13461,"b6b51450","1c2707aa262c60518a9f1aef0813cd6024246005182d793f399a64eaa92c00b2",33],
  ["WAV/BRU1.WAV",13681,"16605d5f","bd2f0e3d4fabe98a829acea07190a37b4bbce657bb15effdf2630378dbfeddf0",33],
  ["WAV/BRU2.WAV",11886,"8288c2d4","335ac72741460c5587f0f0335066eabb4ae107547fef93e333661fac27a0c3e5",33],
  ["WAV/BRU3.WAV",12280,"2313cd03","27af9993ae8fa052e3d1150ec0a564eaca59d87e1d171da540e7276b2ab68d15",33],
  ["WAV/CROC.WAV",3193,"e8a0d570","ac50ac0b31496913acd005256a2d86c1daa8496c5330d9058657a227524a581a",33],
  ["WAV/CUT.WAV",5501,"20924d67","121559de4c4bfb54a2628a124efa2afc4222506d63eefdae0d7db81e30efbbc2",33],
  ["WAV/DIM1.WAV",11934,"7899324e","f4d8b1202bd24a8d8f3fa97fc9f9151a7ed42a722a9c80ae671010090ceb0c04",33],
  ["WAV/DIM2.WAV",15004,"f9e433a8","13d131a5a01451b3bcbe1bc95c2f08b9a319e6ee10b29c132d68110d90285d25",33],
  ["WAV/DIM3.WAV",16294,"704e44ab","1b060276a58ec8c211184bce73d4d720622a24f75365c869a4c08698fccecfbc",33],
  ["WAV/DIN1.WAV",25697,"46871780","8214fc7f8998afa38498df9868ce3d35bed221c075fd4941c9cb10afb3b747eb",33],
  ["WAV/DIN2.WAV",11568,"d76994bd","8b9c8b346a1e581ee57c11bd233342dc2ecbeba78665e2555126be77a3fc025d",33],
  ["WAV/DIN3.WAV",10564,"522c7881","e56981b9894917e84c1dfc9b3e75fdb923529c16cab71753976bb478e6785bb4",33],
  ["WAV/DIN4.WAV",6164,"292a09af","0d08119c027f252f005e92d9eac618baa079bc570fbc22535a55727849d013aa",33],
  ["WAV/EXTRA.WAV",1896,"374ea020","947a3cbdabe84927ee5cc5b502d6f5ba281c69200e9894079b2497efffe49631",33],
  ["WAV/FALL.WAV",14332,"a05361b3","77b5f5f5b7dcfd2312a39f9d225f5f416146726f1c3f600a758a3314e052eff2",33],
  ["WAV/HOOK.WAV",4371,"967b94dc","30cfa3537809c8f1af679689052168d8013a27ff59dc45a53468df5ad5c27d79",33],
  ["WAV/J_2WALL.WAV",1676,"ce52d75a","bfe012b59dadac87c8cf03b8eb65cae064be9fb52ba7b07aa4bedfc98870d048",33],
  ["WAV/J_BUL.WAV",971,"c8d60f1c","a1bfd81c4104e5de8e4924fe1d46747bca5df6584eeadc55bdbe3ddd284b0ad1",33],
  ["WAV/J_FALL.WAV",3349,"4b7476bc","a60a8386165aef0efb8dd7ba352533ae22426675424e5dc31db015f1ebf81307",33],
  ["WAV/J_GUN.WAV",4006,"2a64c0f1","d5c9a3505e16391e21be29c50de77afebfad791efdf6889bd1577b8a64050694",33],
  ["WAV/J_GUN1.WAV",4473,"a687d020","5e322915d2058bfc300d0bd2b04e7862820950ed92c59712683ec4006cc959ea",33],
  ["WAV/J_GUN2.WAV",5857,"44b2dd66","b0a551080ac20a95da44342eb8da30ad9afc098f88b1f2ec157702774d36283e",33],
  ["WAV/J_HANG.WAV",1896,"374ea020","947a3cbdabe84927ee5cc5b502d6f5ba281c69200e9894079b2497efffe49631",33],
  ["WAV/J_JUMP1.WAV",3960,"198a737b","73170328fa3030a22ecbf336a9184114aaae23fc1dad3f64c57c97673fa102dc",33],
  ["WAV/J_JUMP2.WAV",3670,"f3a81596","50d6a3c1e3d614cd07163adf82feec325925f8dc5475da19b344ddb2515a8167",33],
  ["WAV/J_KNIF1.WAV",1848,"83eb4af6","05aef1f3f391a87d93f3b03d2278bc192462f600d70f34d18f4b24c34f144302",33],
  ["WAV/J_KNIF2.WAV",4171,"b240b08f","e75e5303c3db92b1a9bcd4cbbc555cf3eff43d72c72e32f27007a114d45ca6a9",33],
  ["WAV/J_RUN.WAV",1896,"374ea020","947a3cbdabe84927ee5cc5b502d6f5ba281c69200e9894079b2497efffe49631",33],
  ["WAV/J_SHOOT.WAV",20908,"e90fda70","d56e0aaa9174879a5eba3119ea98d591db0c350ec97e00b8b1f8e1cd63018a00",33],
  ["WAV/J_STEPG.WAV",4605,"75a79c38","ccae679fb2067c9007bbfba96d542760151a5529415b331624e4d239a9bbbf3b",33],
  ["WAV/J_STEPW.WAV",2127,"db46bc54","bbfbdb08b28ff482ef9a48b76e318dc282af721f4cfc3118ac099ec913ca371e",33],
  ["WAV/J_STOP.WAV",7238,"ff8ddeba","ed187c6d9a5117e7e4a934ab7ecd4fc6347cd8fa80e8b6a5662914a6114f0d88",33],
  ["WAV/J_STOP1.WAV",4620,"8a9b44f9","ca1b3496d84213b4ff0564bd203fe386620452f282acd25d8a3e2588d8fd8de0",33],
  ["WAV/J_SWIM1.WAV",23325,"cd4917c5","8bc9b0c14b56df8eaaf24e3bd15889b37c549a591a534a8a759b9789bf53faaa",33],
  ["WAV/J_SWIM2.WAV",23481,"78a12dd5","df44eeac32ed3fbae1cda27c9f4151bde56ea900ec76ecdfdb25e2ca42791319",33],
  ["WAV/J_SWIM3.WAV",14037,"f639e53a","7907fe04f20eb26642736864ee9da31f97960ba083dc86235d6d95482fa14228",33],
  ["WAV/J_TELE.WAV",31596,"dafbfde3","091d4d8c48fed80982eb489ffb995451d2a0d645f57440567924771909907afc",33],
  ["WAV/J_TURN1.WAV",6743,"467d15a5","df3a516ef33d2a07451dbcbecfbd4848a9fe73fe91432604949d18a3adeb6928",33],
  ["WAV/J_TURN2.WAV",9152,"97241446","e96a1be0ae7f66fa02309d1fa34e8c3513e05b1c46cc1b06f2f88a3bf87c3560",33],
  ["WAV/J_TURN3.WAV",11000,"49b0279c","8238693f8ce566da701c052eaa26f8de0f8363de9d84f629aeb493de5fdf307b",33],
  ["WAV/J_UP.WAV",5484,"7010cead","cdca9d53f508df029efaad7ec99249737a76262412e745629227e5a75f68d006",33],
  ["WAV/KICK1.WAV",10724,"ab4fad94","ddf6715080bf4e19d355fa6d0e7fa7901f1104040dde8eb0a805bfad6f61f551",33],
  ["WAV/KICK2.WAV",12211,"9dfa1b0f","d96b18db21fa4a821ecd97dbbb608d6ec53f9480c0a6d136a928c1dc388c822b",33],
  ["WAV/LIANA.WAV",7049,"e7c9ebf7","86da3b205fb903c32da3f419d3555bed3e7e0fb54de946bac72deb330bf51d5e",33],
  ["WAV/LIFT.WAV",76227,"b171d6cd","e4b1a454b3c0113eccd3803bc9800e2bac797508805abc074f9afd575e9fc9ab",33],
  ["WAV/MOKR.WAV",2646,"e28cb0ea","f41c3680b238c33701992a2f7b12ab29becf24f6e476693c825f7939e343fedf",33],
  ["WAV/MSTR1.WAV",7974,"2a6f10bd","8a21300f8e4e9253fa04c3fc87880f1b8fcbcaae63eaa0b1a98ab58dd80c0cff",33],
  ["WAV/MSTR2.WAV",12120,"93bf4319","72e43894d4290294a5daa1218e9dc811a39d1dfb734c836b571b3b30ed24682d",33],
  ["WAV/MSTR3.WAV",6164,"292a09af","0d08119c027f252f005e92d9eac618baa079bc570fbc22535a55727849d013aa",33],
  ["WAV/MSTR4.WAV",3028,"358e3c41","36c2372ff4971b4ec02f8a90ee9b91d78df99973235967d115692e8ac4a23208",33],
  ["WAV/PTR1.WAV",19178,"3662e428","bf01c1d2043ee9acb06752307ddca803a3d420451858a3dc806303d4b0b00b27",33],
  ["WAV/PTR2.WAV",18573,"00f43e54","fe2b15890f42e6f836e63b35a4459d1077a16b377109a5571ccb2969d9265510",33],
  ["WAV/PTR3.WAV",19648,"06ae659e","94ba08d7956620b6b258cba79e640061b9a4078941e73fa718d553fa848f47fe",33],
  ["WAV/PTR4.WAV",18573,"9d92ff6c","041d079aeba847f4b262da7c56c901c95582099c6730a6dae080c1dbeae56d2b",33],
  ["WAV/RAM1.WAV",14859,"c67bdd37","409f914f873b8a71e213660e0805046cfd103c70b0e274e20379f0b14971d79f",33],
  ["WAV/RAM2.WAV",11496,"819cda8a","0b25c2f2d607b5fbeea1a5d2c4dcfb0c02c5ec932d39de4ae66017f4c7b8d045",33],
  ["WAV/RAM3.WAV",10354,"80500ec2","1fa5b229775241b17606ebe88860a0e16e08479162b3da57c307affa5be2d8f3",33],
  ["WAV/WATER.WAV",14037,"f639e53a","7907fe04f20eb26642736864ee9da31f97960ba083dc86235d6d95482fa14228",33],
  ["WGP/",2048,"00000000","e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",48],
  ["WGP/-00.WGP",216342,"afe13054","6f2fe5f6290370a4218613573b61d7d9bd0f06ad92b261ac4946d6d266e6e094",33],
  ["WGP/-01.WGP",216342,"afe13054","6f2fe5f6290370a4218613573b61d7d9bd0f06ad92b261ac4946d6d266e6e094",33],
  ["WGP/-02.WGP",253078,"edd62412","45126ef151e402c97fdbccd59bbf3b3707064ef17d483598848b0fd44f451b40",33],
  ["WGP/-03.WGP",217542,"b379f489","e6ba738a5add568f796f878704dc8bfb762cbb109bd63c6bc3447a5e559e5303",33],
  ["WGP/-04.WGP",199350,"941442c0","556b4a085b668c2a0d2af3f870b4fc139753dd96009248f7e14c033187cc8387",33],
  ["WGP/-07.WGP",204950,"7e9a10a5","99bdc3470f75e58a50a72edb6dcbd6b1daac5dc36fe5dafb1987a7b2fc5b4d11",33],
  ["WGP/-08.WGP",235382,"f85b1c05","13715e286290df161043e5e389d68ed69877205dac8b9bc7f23215bf5d6d5fc7",33],
  ["WGP/-09.WGP",221526,"9905ad94","760850b1e982b2fa2220dbc0384e4752581423d73d8dab9b47726e80460c7a08",33],
  ["WGP/-16.WGP",212870,"49e195e5","06606158f1a6a08541d51f82e6080528e92b4cabaa8ebad37e47b03112945794",33],
  ["WGP/-22.WGP",186102,"4ea1fc28","dd526ca3a9752184f24ed23becc2fd565d0d00bf7c9fa853d1ee07cf7346b59a",33],
  ["WGP/-24.WGP",225734,"0217aa3c","3cb3ea45afb71d3405f02dfe98bdb967d2392cff03dbad4aa13c6f6c17a6234e",33],
  ["WGP/-25.WGP",240054,"b6eb2dfb","5e3812f61a7ff18eabe62752997bd8372c5b5b4eb538ce8f8588738f95a95cd4",33],
  ["WGP/-26.WGP",256502,"4e47c107","92d31e4744c0d2cc9ac1a8a2dcd3fa7d535ed7beeb58a3432decee0d6e0ad8c6",33],
  ["WGP/C1_12.WGP",160358,"39f3651f","93c50baac7d8532a01dd3bd0e8742f453415fce8eb32f34816ea2c7d26902d66",33],
  ["WGP/LAB01_01.WGP",223382,"43c57fce","8f0dffe25e7212a43d368607249bff5be43f3465cfbd5845efa92dc7da7245da",33],
  ["WGP/LAB01_02.WGP",203014,"c01ff073","46f5ddd0401f4b95a083f50a1036be4a0c1b61a3760ec34210c297a93211af20",33],
  ["WGP/LAB01_08.WGP",226342,"e17cc652","906cbd0d51439ef602b876dd8d199ecd8f21475d50616518f45f5e03f9cb27c5",33],
  ["WGP/LAB01_09.WGP",165638,"16aa854f","95e998eb0a606646c2f8fb384c6019a9bdddae429f4bb2bfb97234786036c740",33],
  ["WGP/LAB01_10.WGP",179398,"4fba6062","2b90d1d73984ac62bbf7c6048da24600037c1058da2cdecbab43d037ddd6ce66",33],
  ["WGP/LAB01_11.WGP",209206,"53e2ec6d","b91c55b61eab2eac361ef8c60edb8c58754c15abc684d52a40293268532350a9",33],
  ["WGP/TITLE.BMP",308278,"64e6b0f4","a6b76ddacb5eb6eac56a280d836ce6ff94c9b38c97769f40902cffb1ec66ae3a",33],
  ["WGP/TITLE1.BMP",308278,"eadfd786","ea6bb3933796cb3ad9d852a607699d48907c4b67e1fc44b62cc31ce65e86a1b8",33],
  ["WGP/TITLE2.BMP",308278,"730432e0","c5811f93fbda085a6a6f0f869ae9dbc0a7c3af3200f4a96d0966b5ac57660241",33],
  ["WGP/TITLE3.BMP",308278,"405512a9","8704841922c2359e422e792992ad7de36d612c54f589583359c0ff560c454b43",33],
];
const CATALOG_SHA = '2d63b3834bf3a65c1121ef78132df24ffc237fc533b553bf733144af4d1f7d15';
const MANIFEST_SHA = '4733171858b78db3faedd8a9e76ef71fd2b585f0d8bf9c31d2c14c4b12944a49';
const CLOSURE_SHA = 'c0cd8ec2dbfce76a826dd9000a815862e50c7bb5a623e9b869272cc8aa0d9b1f';
const sorted = rows => [...rows].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const regular = rows => rows.filter(r => !r[0].endsWith('/'));
function verifyCatalog(rows) {
  const zip = require('../lib/zip-mount');
  const seen = new Set();
  for (const [name, size, crc, hash, attrs] of rows) {
    const path = zip.guestRelative(name);
    assert(path, 'nonempty safe member');
    assert.strictEqual(path.replace(/\\/g, '/') + (name.endsWith('/') ? '/' : ''),
      name, 'canonical exact member spelling');
    assert(!seen.has(path.toUpperCase()), 'no casefold collision');
    seen.add(path.toUpperCase());
    const directory = name.endsWith('/');
    const type = (attrs >>> 16) & 0xf000;
    assert(type === 0 || type === (directory ? 0x4000 : 0x8000), 'safe regular member type');
    assert.strictEqual(!!(attrs & 16), directory, 'directory attribute agrees');
    assert(Number.isSafeInteger(size) && size >= 0, 'safe length');
    assert(/^[a-f0-9]{8}$/.test(crc) && /^[a-f0-9]{64}$/.test(hash), 'member hashes');
  }
  assert.strictEqual(rows.length, 285, 'complete original catalog count');
  const files = regular(sorted(rows));
  assert.strictEqual(files.length, 264, 'complete regular file count');
  assert.strictEqual(rows.length - files.length, 21, 'complete directory count');
  assert.strictEqual(files.reduce((sum, r) => sum + r[1], 0), 18793707, 'original byte total');
  assert.strictEqual(sha(JSON.stringify(sorted(rows))), CATALOG_SHA, 'original catalog digest');
  assert.strictEqual(sha(JSON.stringify(files.map(r => r.slice(0, 4)))), MANIFEST_SHA,
    'original per-member manifest digest');
  assert.strictEqual(sha(JSON.stringify(files.map(r => r.slice(0, 2)))), CLOSURE_SHA,
    'required closure digest');
  assert.deepStrictEqual(files.find(r => r[0] === 'INSTALL.EXE'), [
    'INSTALL.EXE', 494000, '68d44e80',
    'ee743cca4713b46dc57952f9ace68a53434472e3934cb32e25f6c87703667373', 33,
  ], 'original installer identity');
}
function verify(app) {
  assert(app, 'original installer registered');
  assert.strictEqual(app.name, 'Bermuda Syndrome (1996 original demo installer/setup)',
    'demo installer identity');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.requiredFiles, true, 'required complete distribution');
  assert.strictEqual(app.exe, root + 'INSTALL.EXE', 'original INSTALL.EXE host launch');
  assert.strictEqual(app.exeGuestPath, guest + '\\INSTALL.EXE', 'exact installer guest map');
  assert.strictEqual(app.workingDirectory, guest, 'original disc working directory');
  const expected = regular(CATALOG).filter(r => r[0] !== 'INSTALL.EXE').map(([name, size]) => ({
    url: root + name, vfsPath: guest + '\\' + name.replace(/\//g, '\\'), size,
  }));
  assert.deepStrictEqual(app.files, expected, 'exact 263 companion nested required closure');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'requiredFiles', 'exe', 'exeGuestPath', 'workingDirectory', 'files',
  ].sort(), 'no installed output, fake DLL, settings, OS override or terms acceptance');
}
function verifyRegistration(apps, desktop) {
  verify(apps[id]);
  assert.strictEqual(Object.values(apps).filter(a => (a.exe || '').startsWith(root)).length,
    1, 'single original distribution launch; no game bypass');
  assert(!desktop.some(([key]) => key === id), 'no desktop publication');
}
// RAM-only archive verifier, shared by the documented recovery recipe.
function verifyArchive(archive) {
  const zip = require('../lib/zip-mount');
  assert.strictEqual(archive.length, 13706765, 'pinned archive size');
  assert.strictEqual(sha(archive), ARCHIVE_SHA, 'pinned archive SHA256');
  const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
  assert.strictEqual(entries.length, 285, 'complete archive count');
  const rows = [], data = new Map(), seen = new Set();
  for (const e of entries) {
    const path = zip.guestRelative(e.name);
    assert(path && !seen.has(path.toUpperCase()), 'safe unique archive member');
    seen.add(path.toUpperCase());
    const type = (e.externalAttrs >>> 16) & 0xf000;
    assert(type === 0 || type === (e.isDirectory ? 0x4000 : 0x8000), 'safe regular archive type');
    assert(!(e.flags & 1), 'unencrypted original member');
    let bytes;
    if (e.isDirectory) {
      // Original directories declare 2048/4096 bytes but inflate to zero.
      const p = e.localHeaderOffset;
      assert.strictEqual(archive.readUInt32LE(p), 0x04034b50, 'local directory header');
      assert.strictEqual(archive.readUInt16LE(p + 6), e.flags);
      assert.strictEqual(archive.readUInt16LE(p + 8), 8);
      assert.strictEqual(e.method, 8);
      const n = archive.readUInt16LE(p + 26), extra = archive.readUInt16LE(p + 28);
      assert.strictEqual(archive.subarray(p + 30, p + 30 + n).toString('ascii'), e.name);
      const start = p + 30 + n + extra;
      assert(start + e.compressedSize <= archive.length, 'bounded directory payload');
      bytes = require('zlib').inflateRawSync(archive.subarray(start, start + e.compressedSize),
        { maxOutputLength: 4096 });
      assert.strictEqual(bytes.length, 0, 'original empty directory stream');
    } else {
      bytes = Buffer.from(zip.extractSync(source, e, { maxEntryBytes: 2000000 }));
      assert.strictEqual(bytes.length, e.uncompressedSize, 'regular member length');
    }
    const crc = zip.crc32(bytes).toString(16).padStart(8, '0');
    assert.strictEqual(crc, e.crc.toString(16).padStart(8, '0'), 'every member CRC32');
    rows.push([e.name, e.uncompressedSize, crc, sha(bytes), e.externalAttrs]);
    if (!e.isDirectory) data.set(e.name, bytes);
  }
  verifyCatalog(rows);
  return { entries, data };
}
function run() {
  verifyCatalog(CATALOG);
  verifyRegistration(APPS, DESKTOP_APPS);
  const faults = [
    ['launch bypass', a => { a.exe = root + 'BERMUDA.EXE'; }, /original INSTALL.EXE host launch/],
    ['host case', a => { a.exe = root + 'install.exe'; }, /original INSTALL.EXE host launch/],
    ['game label', a => { a.name = 'Bermuda Syndrome'; }, /demo installer identity/],
    ['guest case', a => { a.exeGuestPath = guest + '\\install.exe'; }, /exact installer guest map/],
    ['guest root', a => { a.exeGuestPath = 'C:\\INSTALL.EXE'; }, /exact installer guest map/],
    ['working directory', a => { a.workingDirectory = 'C:\\BERMUDA'; }, /original disc working directory/],
    ['optional distribution', a => { a.requiredFiles = false; }, /required complete distribution/],
    ['omitted nested file', a => { a.files.splice(a.files.findIndex(f => f.url.endsWith('/00/SCR.MOV')), 1); }, /nested required closure/],
    ['root assets only', a => { a.files = a.files.filter(f => !f.url.slice(root.length).includes('/')); }, /nested required closure/],
    ['case changed', a => { a.files[0].url = a.files[0].url.toLowerCase(); }, /nested required closure/],
    ['flattened guest', a => { a.files[0].vfsPath = guest + '\\SCR.MOV'; }, /nested required closure/],
    ['wrong size', a => { a.files[0].size++; }, /nested required closure/],
    ['directory as file', a => { a.files.push({ url: root + '00/', vfsPath: guest + '\\00', size: 2048 }); }, /nested required closure/],
    ['extra file', a => { a.files.push({ url: root + 'SETUP.DLL', size: 1 }); }, /nested required closure/],
    ['duplicate file', a => { a.files.push({ ...a.files[0] }); }, /nested required closure/],
    ['reordered files', a => { a.files.reverse(); }, /nested required closure/],
    ['public media', a => { a.localOnly = false; }, /local preparation only/],
    ...['registry', 'osVersion', 'acceptTerms', 'args', 'installedFiles', 'launchPrefs'].map(key =>
      [key, a => { a[key] = {}; }, /no installed output/]),
  ];
  for (const [label, change, error] of faults) {
    const copy = JSON.parse(JSON.stringify(APPS[id]));
    change(copy);
    assert.throws(() => verify(copy), error, label);
  }
  const catalogFaults = [
    ['omitted member', rows => rows.pop(), /catalog count/],
    ['directory omitted', rows => rows.splice(rows.findIndex(r => r[0] === '00/'), 1), /catalog count/],
    ['case collision', rows => { rows[1][0] = rows[0][0].toLowerCase(); }, /casefold collision/],
    ['unsafe path', rows => { rows[0][0] = '../x'; }, /escapes its mount root/],
    ['symlink', rows => { rows[0][4] = 0xa000 << 16; }, /safe regular member type/],
    ['directory metadata', rows => { rows[0][4] = 33; }, /directory attribute agrees/],
    ['case spelling', rows => { rows.find(r => r[0] === 'INSTALL.EXE')[0] = 'install.exe'; }, /catalog digest/],
    ['byte total', rows => { rows.find(r => r[0] === 'INSTALL.EXE')[1]++; }, /original byte total/],
    ['SHA changed', rows => { rows.find(r => r[0] === 'INSTALL.EXE')[3] = '0'.repeat(64); }, /catalog digest/],
  ];
  for (const [label, change, error] of catalogFaults) {
    const copy = JSON.parse(JSON.stringify(CATALOG));
    change(copy);
    assert.throws(() => verifyCatalog(copy), error, label);
  }
  assert.throws(() => verifyRegistration({ ...APPS, bypass: {
    ...APPS[id], exe: root + 'BERMUDA.EXE',
  } }, DESKTOP_APPS), /no game bypass/);
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [id, 'Bermuda', '']]),
    /no desktop publication/);
  console.log('PASS Bermuda demo installer spec, original 285/264/21 catalog, ' +
    (faults.length + catalogFaults.length + 2) + ' intended fault controls; runtime untested');
}
module.exports = { CATALOG, ARCHIVE_SHA, CATALOG_SHA, MANIFEST_SHA, CLOSURE_SHA,
  verifyCatalog, verify, verifyRegistration, verifyArchive };
if (require.main === module) run();
