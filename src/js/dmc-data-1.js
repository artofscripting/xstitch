/*
 * DMC stranded cotton (Art. 117) shade table, part 1 of 2: reds to blues.
 * Format: code,name,hex — entries separated by ";", in DMC color-card order.
 * Hex values are the commonly published screen approximations of each thread;
 * real floss varies by dye lot and monitor, so always check against a shade card.
 */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  XS.DMC_RAW = (XS.DMC_RAW || '') + [
    // Salmon, coral, melon
    '3713,Salmon Very Light,FFE2E2;761,Salmon Light,FFC9C9;760,Salmon,F5ADAD;3712,Salmon Medium,F18787;3328,Salmon Dark,E36D6D;347,Salmon Very Dark,BF2D2D',
    '353,Peach,FED7CC;352,Coral Light,FD9C97;351,Coral,E96A67;350,Coral Medium,E04848;349,Coral Dark,D21035;817,Coral Red Very Dark,BB051F',
    '3708,Melon Light,FFCBD5;3706,Melon Medium,FFADBC;3705,Melon Dark,FF7992;3801,Melon Very Dark,E74967',
    // Reds and garnets
    '666,Bright Red,E31D42;321,Red,C72B3B;304,Red Medium,B71F33;498,Red Dark,A7132B;816,Garnet,970B23;815,Garnet Medium,87071F;814,Garnet Dark,7B001B',
    '894,Carnation Very Light,FFB2BB;893,Carnation Light,FC90A2;892,Carnation Medium,FF798C;891,Carnation Dark,FF5773',
    '818,Baby Pink,FFDFD9;957,Geranium Pale,FDB5B5;956,Geranium,FF9191;309,Rose Dark,BA4A4A',
    // Dusty rose, raspberry, rose
    '963,Dusty Rose Ultra Very Light,FFD7D7;3716,Dusty Rose Medium Very Light,FFBDBD;962,Dusty Rose Medium,E68A8A;961,Dusty Rose Dark,CF7373',
    '3833,Raspberry Light,EA8699;3832,Raspberry Medium,DB556E;3831,Raspberry Dark,B32F48;777,Raspberry Very Dark,913546',
    '819,Baby Pink Light,FFEEEB;3326,Rose Light,FBADB4;776,Pink Medium,FCB0B9;899,Rose Medium,F27688;335,Rose,EE546E;326,Rose Very Dark,B33B4B',
    '151,Dusty Rose Very Light,F0CED4;3354,Dusty Rose Light,E4A6AC;3733,Dusty Rose,E8879B;3731,Dusty Rose Very Dark,DA6783;3350,Dusty Rose Ultra Dark,BC4365;150,Dusty Rose Ultra Very Dark,AB0249',
    // Mauve, cranberry, cyclamen, plum
    '3689,Mauve Light,FBBFC2;3688,Mauve Medium,E7A9AC;3687,Mauve,C96B70;3803,Mauve Dark,AB3357;3685,Mauve Very Dark,881531',
    '605,Cranberry Very Light,FFC0CD;604,Cranberry Light,FFB0BE;603,Cranberry,FFA4BE;602,Cranberry Medium,E24874;601,Cranberry Dark,D1286A;600,Cranberry Very Dark,CD2F63',
    '3806,Cyclamen Pink Light,FF8CAE;3805,Cyclamen Pink,F3478B;3804,Cyclamen Pink Dark,E02876',
    '3609,Plum Ultra Light,F4AED5;3608,Plum Very Light,EA9CC4;3607,Plum Light,C54989;718,Plum,9C2462;917,Plum Medium,9B1359;915,Plum Dark,820043',
    // Shell pink, antique mauve
    '225,Shell Pink Ultra Very Light,FFDFD5;224,Shell Pink Very Light,EBB7AF;152,Shell Pink Medium Light,E2A099;223,Shell Pink Light,CC847C;3722,Shell Pink Medium,BC6C64;3721,Shell Pink Dark,A14B51;221,Shell Pink Very Dark,883E43',
    '778,Antique Mauve Very Light,DFB3BB;3727,Antique Mauve Light,DBA9B2;316,Antique Mauve Medium,B7737F;3726,Antique Mauve Dark,9B5B66;315,Antique Mauve Medium Dark,814952;3802,Antique Mauve Very Dark,714149;902,Garnet Very Dark,822637',
    // Antique violet, grape, lavender, violet
    '3743,Antique Violet Very Light,D7CBD3;3042,Antique Violet Light,B79DA7;3041,Antique Violet Medium,956F7C;3740,Antique Violet Dark,785762',
    '3836,Grape Light,BA91AA;3835,Grape Medium,946083;3834,Grape Dark,72375D;154,Grape Very Dark,572433',
    '211,Lavender Light,E3CBE3;210,Lavender Medium,C39FC3;209,Lavender Dark,A37BA7;208,Lavender Very Dark,835B8B;3837,Lavender Ultra Dark,6C3A6E;327,Violet Dark,633666',
    '153,Violet Very Light,E6CCD9;554,Violet Light,DBB3CB;553,Violet,A3638B;552,Violet Medium,803A6B;550,Violet Very Dark,5C184E',
    // Blue violet, cornflower, lavender blue
    '3747,Blue Violet Very Light,D3D7ED;341,Blue Violet Light,B7BFDD;156,Blue Violet Medium Light,A3AED1;340,Blue Violet Medium,ADA7C7;155,Blue Violet Medium Dark,9891B6;3746,Blue Violet Dark,776B98;333,Blue Violet Very Dark,5C5478',
    '157,Cornflower Blue Very Light,BBC3D9;794,Cornflower Blue Light,8F9CC1;793,Cornflower Blue Medium,707DA2;3807,Cornflower Blue,60678C;792,Cornflower Blue Dark,555B7B;158,Cornflower Blue Medium Very Dark,4C526E;791,Cornflower Blue Very Dark,464563',
    '3840,Lavender Blue Light,B0C0DA;3839,Lavender Blue Medium,7B8EAB;3838,Lavender Blue Dark,5C7294',
    // Delft, royal, blue, electric blue
    '800,Delft Blue Pale,C0CCDE;809,Delft Blue,94A8C6;799,Delft Blue Medium,748EB6;798,Delft Blue Dark,466A8E;797,Royal Blue,13477D;796,Royal Blue Dark,11416D;820,Royal Blue Very Dark,0E365C',
    '162,Blue Ultra Very Light,DBECF5;827,Blue Very Light,BDDDED;813,Blue Light,A1C2D7;826,Blue Medium,6B9EBF;825,Blue Dark,4781A5;824,Blue Very Dark,396987',
    '996,Electric Blue Medium,30C2EC;3843,Electric Blue,14AAD0;995,Electric Blue Dark,2696B6',
    '3846,Turquoise Bright Light,06E3E6;3845,Turquoise Bright Medium,04C4CA;3844,Turquoise Bright Dark,12AEBA',
    // Blue gray, baby blue, navy, antique blue
    '159,Blue Gray Light,C7CAD7;160,Blue Gray Medium,999FB7;161,Blue Gray,7880A4',
    '3756,Baby Blue Ultra Very Light,EEFCFC;775,Baby Blue Very Light,D9EBF1;3841,Baby Blue Pale,CDDFED;3325,Baby Blue Light,B8D2E6;3755,Baby Blue,93B4CE;334,Baby Blue Medium,739FC1;322,Baby Blue Dark,5A8FB8;312,Baby Blue Very Dark,35668B;803,Baby Blue Ultra Very Dark,2C597C',
    '336,Navy Blue,253B73;823,Navy Blue Dark,213063;939,Navy Blue Very Dark,1B2853',
    '3753,Antique Blue Ultra Very Light,DBE2E9;3752,Antique Blue Very Light,C7D1DB;932,Antique Blue Light,A2B5C6;931,Antique Blue Medium,6A859E;930,Antique Blue Dark,455C71;3750,Antique Blue Very Dark,384C5E',
    // Sky blue, wedgewood, peacock, turquoise
    '828,Sky Blue Very Light,C5E8ED;3761,Sky Blue Light,ACD8E2;519,Sky Blue,7EB1C8;518,Wedgewood Light,4F93A7;3760,Wedgewood Medium,3E85A2;517,Wedgewood Dark,3B768F;3842,Wedgewood Very Dark,32667C;311,Wedgewood Ultra Very Dark,1C5066',
    '747,Peacock Blue Very Light,E5FCFD;3766,Peacock Blue Light,99CFD9;807,Peacock Blue,64ABBA;806,Peacock Blue Dark,3D95A5;3765,Peacock Blue Very Dark,347F8C',
    '3811,Turquoise Very Light,BCE3E6;598,Turquoise Light,90C3CC;597,Turquoise,5BA3B3;3810,Turquoise Dark,488E9A;3809,Turquoise Very Dark,3F7C85;3808,Turquoise Ultra Very Dark,366970'
  ].join(';') + ';';
})(typeof self !== 'undefined' ? self : globalThis);
