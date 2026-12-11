/* DMC stranded cotton shade table, part 2 of 2: greens to neutrals, plus shades 01-35. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  XS.DMC_RAW = (XS.DMC_RAW || '') + [
    // Gray green, teal, sea green, aquamarine
    '928,Gray Green Very Light,DDE3E3;927,Gray Green Light,BDCBCB;926,Gray Green Medium,98AEAE;3768,Gray Green Dark,657F7F;924,Gray Green Very Dark,566A6A',
    '3849,Teal Green Light,52B3A4;3848,Teal Green Medium,559392;3847,Teal Green Dark,347D75',
    '964,Sea Green Light,A9E2D8;959,Sea Green Medium,59C7B4;958,Sea Green Dark,3EB6A1;3812,Sea Green Very Dark,2F8C84',
    '3851,Green Bright Light,49B3A1;943,Green Bright Medium,3D9384;3850,Green Bright Dark,378477',
    '993,Aquamarine Very Light,90C0B4;992,Aquamarine Light,6FAE9F;3814,Aquamarine,508B7D;991,Aquamarine Dark,477B6E',
    // Jade, celadon, blue green, nile, emerald
    '966,Jade Ultra Very Light,B9D7C0;564,Jade Very Light,A7CDAF;563,Jade Light,8FC098;562,Jade Medium,53976A;505,Jade Green,338362',
    '3817,Celadon Green Light,99C3AA;3816,Celadon Green,65A57D;163,Celadon Green Medium,4D8361;3815,Celadon Green Dark,477759;561,Celadon Green Very Dark,2C6A45',
    '504,Blue Green Very Light,C4DECC;3813,Blue Green Light,B2D4BD;503,Blue Green Medium,7BAC94;502,Blue Green,5B9071;501,Blue Green Dark,396F52;500,Blue Green Very Dark,044D33',
    '955,Nile Green Light,A2D6AD;954,Nile Green,88BA91;913,Nile Green Medium,6DAB77',
    '912,Emerald Green Light,1B9D6B;911,Emerald Green Medium,189065;910,Emerald Green Dark,187E56;909,Emerald Green Very Dark,156F49;3818,Emerald Green Ultra Very Dark,115A3B',
    // Pistachio, forest, yellow green, hunter
    '369,Pistachio Green Very Light,D7EDCC;368,Pistachio Green Light,A6C298;320,Pistachio Green Medium,69885A;367,Pistachio Green Dark,617A52;319,Pistachio Green Very Dark,205F2E;890,Pistachio Green Ultra Dark,174923',
    '164,Forest Green Light,C8D8B8;989,Forest Green,8DA675;988,Forest Green Medium,738B5B;987,Forest Green Dark,587141;986,Forest Green Very Dark,405230',
    '772,Yellow Green Very Light,E4ECD4;3348,Yellow Green Light,CCD9B1;3347,Yellow Green Medium,71935C;3346,Hunter Green,406A3A;3345,Hunter Green Dark,1B5915;895,Hunter Green Very Dark,1B5300',
    // Chartreuse, kelly, parrot, avocado
    '704,Chartreuse Bright,9ECF34;703,Chartreuse,7BB547;702,Kelly Green,47A72F;701,Green Light,3F8F29;700,Green Bright,07731B;699,Green,056517',
    '907,Parrot Green Light,C7E666;906,Parrot Green Medium,7FB335;905,Parrot Green Dark,628A28;904,Parrot Green Very Dark,557822',
    '472,Avocado Green Ultra Light,D8E498;471,Avocado Green Very Light,AEBF79;470,Avocado Green Light,94AB4F;469,Avocado Green,72843C;937,Avocado Green Medium,627133;936,Avocado Green Very Dark,4C5826;935,Avocado Green Dark,424D21;934,Avocado Green Black,313919',
    // Fern, green gray, pine, moss, olive, khaki
    '523,Fern Green Light,ABB197;3053,Green Gray,9CA482;3052,Green Gray Medium,889268;3051,Green Gray Dark,5F6648;524,Fern Green Very Light,C4CDAC;522,Fern Green,969E7E;520,Fern Green Dark,666D4F',
    '3364,Pine Green,83975F;3363,Pine Green Medium,728256;3362,Pine Green Dark,5E6B47',
    '165,Moss Green Very Light,EFF4A4;3819,Moss Green Light,E0E868;166,Moss Green Medium Light,C0C840;581,Moss Green,A7AE38;580,Moss Green Dark,888D33',
    '734,Olive Green Light,C7C077;733,Olive Green Medium,BCB34C;732,Olive Green,948C36;731,Olive Green Dark,938B37;730,Olive Green Very Dark,827B30',
    '3013,Khaki Green Light,B9B982;3012,Khaki Green Medium,A6A75D;3011,Khaki Green Dark,898A58',
    // Mustard, golden olive, drab brown, yellow beige, hazelnut
    '372,Mustard Light,CCB784;371,Mustard,BFA671;370,Mustard Medium,B89D64',
    '834,Golden Olive Very Light,DBBE7F;833,Golden Olive Light,C8AB6C;832,Golden Olive,BD9B51;831,Golden Olive Medium,AA8F56;830,Golden Olive Dark,8D784B;829,Golden Olive Very Dark,7E6B42',
    '613,Drab Brown Very Light,DCC4AA;612,Drab Brown Light,BC9A78;611,Drab Brown,967656;610,Drab Brown Dark,796047',
    '3047,Yellow Beige Light,E7D6C1;3046,Yellow Beige Medium,D8BC9A;3045,Yellow Beige Dark,BC966A;167,Yellow Beige Very Dark,A77C49',
    '746,Off White,FCFCEE;677,Old Gold Very Light,F5ECCB;422,Hazelnut Brown Light,C69F7B;3828,Hazelnut Brown,B78B61;420,Hazelnut Brown Dark,A07042;869,Hazelnut Brown Very Dark,835E39',
    // Topaz, old gold, straw, lemon, yellow
    '728,Topaz,E4B468;783,Topaz Medium,CE9124;782,Topaz Dark,AE7720;781,Topaz Very Dark,A26D20;780,Topaz Ultra Very Dark,94631A',
    '676,Old Gold Light,E5CE97;729,Old Gold Medium,D0A53E;680,Old Gold Dark,BC8D0E;3829,Old Gold Very Dark,A98204',
    '3822,Straw Light,F6DC98;3821,Straw,F3CE75;3820,Straw Dark,DFB65F;3852,Straw Very Dark,CD9D37',
    '445,Lemon Light,FFFB8B;307,Lemon,FDED54;973,Canary Bright,FFE300;444,Lemon Dark,FFD600',
    '3078,Golden Yellow Very Light,FDF9CD;727,Topaz Very Light,FFF1AF;726,Topaz Light,FDD755;725,Topaz Medium Light,FFC840;972,Canary Deep,FFB515',
    '745,Yellow Pale Light,FFE9AD;744,Yellow Pale,FFE793;743,Yellow Medium,FED376;742,Tangerine Light,FFBF57;741,Tangerine Medium,FFA32B;740,Tangerine,FF8B00',
    // Pumpkin, burnt orange, apricot, orange spice, copper
    '970,Pumpkin Light,F78B13;971,Pumpkin,F67F00;947,Burnt Orange,FF7B4D;946,Burnt Orange Medium,EB6307;900,Burnt Orange Dark,D15807',
    '967,Apricot Very Light,FFDED5;3824,Apricot Light,FECDC2;3341,Apricot,FCAB98;3340,Apricot Medium,FF836F;608,Burnt Orange Bright,FD5D35;606,Orange Red Bright,FA3203',
    '951,Tawny Light,FFE2CF;3856,Mahogany Ultra Very Light,FFD3B5;722,Orange Spice Light,F7976F;721,Orange Spice Medium,F27842;720,Orange Spice Dark,E55C1F;3825,Pumpkin Pale,FDBD96',
    '922,Copper Light,E27323;921,Copper,C66218;920,Copper Medium,AC5414;919,Red Copper,A64510;918,Red Copper Dark,82340A',
    // Tawny, mahogany, autumn gold, golden brown
    '3770,Tawny Very Light,FFEEE3;945,Tawny,FBD5BB;402,Mahogany Very Light,F7A777;3776,Mahogany Light,CF7939;301,Mahogany Medium,B35F2B;400,Mahogany Dark,8F430F;300,Mahogany Very Dark,6F2F00',
    '3823,Yellow Ultra Pale,FFFDE3;3855,Autumn Gold Light,FAD396;3854,Autumn Gold Medium,F2AF68;3853,Autumn Gold Dark,F29746',
    '3827,Golden Brown Pale,F7BB77;977,Golden Brown Light,DC9C56;976,Golden Brown Medium,C28142;3826,Golden Brown,AD7239;975,Golden Brown Dark,914F12',
    // Peach, terra cotta, rosewood, desert sand
    '948,Peach Very Light,FEE7DA;754,Peach Light,F7CBBF;3771,Terra Cotta Ultra Very Light,F4BBA9;758,Terra Cotta Very Light,EEAA9B;3778,Terra Cotta Light,D98978;356,Terra Cotta Medium,C56A5B;3830,Terra Cotta,B95544;355,Terra Cotta Dark,984436;3777,Terra Cotta Very Dark,863022',
    '3779,Rosewood Ultra Very Light,F8CAC8;3859,Rosewood Light,BA8B7C;3858,Rosewood Medium,964A3F;3857,Rosewood Dark,68251A',
    '3774,Desert Sand Very Light,F3E1D7;950,Desert Sand Light,EED3C4;3064,Desert Sand,C48E70;407,Desert Sand Medium,BB8161;3773,Desert Sand Dark,B67552;3772,Desert Sand Very Dark,A06C50;632,Desert Sand Ultra Very Dark,875539',
    // Shell gray, cocoa, tan, browns
    '453,Shell Gray Light,D7CECB;452,Shell Gray Medium,C0B3AE;451,Shell Gray Dark,917B73;3861,Cocoa Light,A68881;3860,Cocoa,7D5D57;779,Cocoa Dark,624B45',
    '712,Cream,FFFBEF;739,Tan Ultra Very Light,F8E4C8;738,Tan Very Light,ECCC9E;437,Tan Light,E4BB8E;436,Tan,CB9051;435,Brown Very Light,B87748;434,Brown Light,985E33;433,Brown Medium,7A451F',
    '801,Coffee Brown Dark,653919;898,Coffee Brown Very Dark,492A13;938,Coffee Brown Ultra Dark,361F0E;3371,Black Brown,1E1108',
    '543,Beige Brown Ultra Very Light,F2E3CE;3864,Mocha Beige Light,CBB69C;3863,Mocha Beige Medium,A4835C;3862,Mocha Beige Dark,8A6E4E;3031,Mocha Brown Very Dark,4B3C2A',
    // Whites, beige gray, brown gray, mocha
    'B5200,Snow White,FFFFFF;Blanc,White,FCFBF8;3865,Winter White,F9F7F1;Ecru,Ecru,F0EADA',
    '822,Beige Gray Light,E7E2D3;644,Beige Gray Medium,DDD8CB;642,Beige Gray Dark,A49878;640,Beige Gray Very Dark,857B61;3787,Brown Gray Dark,625D50;3021,Brown Gray Very Dark,4F4B41',
    '3024,Brown Gray Very Light,EBEAE7;3023,Brown Gray Light,B1AA97;3022,Brown Gray Medium,8E9078;535,Ash Gray Very Light,636458',
    '3033,Mocha Brown Very Light,E3D8CC;3782,Mocha Brown Light,D2BCA6;3032,Mocha Brown Medium,B39F8B;3790,Beige Gray Ultra Dark,7F6A55;3781,Mocha Brown Dark,6B5743;3866,Mocha Brown Ultra Very Light,FAF6F0',
    '842,Beige Brown Very Light,D1BAA1;841,Beige Brown Light,B69B7E;840,Beige Brown Medium,9A7C5C;839,Beige Brown Dark,675541;838,Beige Brown Very Dark,594937',
    // Grays and black
    '3072,Beaver Gray Very Light,E6E8E8;648,Beaver Gray Light,BCB4AC;647,Beaver Gray Medium,B0A69C;646,Beaver Gray Dark,877D73;645,Beaver Gray Very Dark,6E655C;844,Beaver Gray Ultra Dark,484848',
    '762,Pearl Gray Very Light,ECECEC;415,Pearl Gray,D3D3D6;318,Steel Gray Light,ABABAB;414,Steel Gray Dark,8C8C8C',
    '168,Pewter Very Light,D1D1D1;169,Pewter Light,848484;317,Pewter Gray,6C6C6C;413,Pewter Gray Dark,565656;3799,Pewter Gray Very Dark,424242;310,Black,000000',
    // Shades 01-35 (added to the range in 2017)
    '01,White Tin,E3E3E6;02,Tin,D7D7D8;03,Tin Medium,B8B8BB;04,Tin Dark,AEAEB1;05,Driftwood Light,E3CCBE;06,Driftwood Medium Light,DCC6B8;07,Driftwood,8F7B6E;08,Driftwood Dark,6A5046;09,Cocoa Very Dark,552014',
    '10,Tender Green Very Light,EDFED9;11,Tender Green Light,E2EDB5;12,Tender Green,CDD99A;13,Nile Green Medium Light,BFF6E0;14,Apple Green Pale,D0FBB2;15,Apple Green,D1EDA4;16,Chartreuse Light,C9C258;17,Yellow Plum Light,E5E272;18,Yellow Plum,D9D56D',
    '19,Autumn Gold Medium Light,F7C95F;20,Shrimp,F7AF93;21,Alizarin Light,D79982;22,Alizarin,BC604E;23,Apple Blossom,EDE2ED;24,White Lavender,E0D7EE;25,Lavender Ultra Light,DAD2E9;26,Lavender Pale,D7CAE6;27,White Violet,F0EEF9',
    '28,Eggplant Medium Light,9086A9;29,Eggplant,674076;30,Blueberry Medium Light,7D77A5;31,Blueberry,50518D;32,Blueberry Dark,4D2E8A;33,Fuchsia,9C599E;34,Fuchsia Dark,7D3064;35,Fuchsia Very Dark,46052D'
  ].join(';') + ';';
})(typeof self !== 'undefined' ? self : globalThis);
