// Sprites de manos finger-gun para el modo secreto Jojo
export const HAND_SRC_W = 46;
export const HAND_SRC_H = 60;
export const HAND_PAD_X = 4;
export const HAND_PAD_Y = 6;
export const JOJO_HAND_W = HAND_SRC_W + HAND_PAD_X * 2;
export const JOJO_HAND_H = HAND_SRC_H + HAND_PAD_Y + 2;

export const HAND_PALETTE: ReadonlyArray<readonly [number, number, number]> = [[24, 15, 13], [66, 42, 34], [96, 62, 50], [124, 82, 66], [148, 100, 82], [168, 118, 96], [186, 134, 110], [204, 150, 124], [220, 166, 140], [234, 182, 156], [245, 200, 174], [252, 218, 196]];
export const HAND_CODES = "abcdefghijkl";

export const LEFT_INDEX_TIP = { x: 36 + HAND_PAD_X, y: 5 + HAND_PAD_Y } as const;
export const LEFT_THUMB_TIP = { x: 22 + HAND_PAD_X, y: 9 + HAND_PAD_Y } as const;
export const RIGHT_INDEX_TIP = { x: 12 + HAND_PAD_X, y: 4 + HAND_PAD_Y } as const;
export const RIGHT_THUMB_TIP = { x: 22 + HAND_PAD_X, y: 8 + HAND_PAD_Y } as const;

export const LEFT_HAND_RLE = "127.3a42.aegfa41.a2gfda39.afhgeca39.a2hgdca26.4a8.aghgecba25.ahjiha6.af2hgdcba24.afg2h2ga5.ahihfc2ba24.a2ghg2fea3.agi2hecba25.ae3g2feda.aghihgecba26.a5gfec2a3hgfcba27.af4gfeda3hgfd2ba27.af4g2fdf3hfecba28.a3fg3fdeihgfd2ba28.ae2f3gfedihgecba29.af3ghgfdc2hgeba30.aeghih2fdcfhgdba31.aghig2fdcfhfcba31.ag2h2gfdbfgecba31.af3gfedb2fdba31.aeghg2fedbfecba31.ae4gfedbec2ba31.afg2hgfedbc3ba31.af3h2gfdbc2ba32.aghih2gfdbc2ba31.ag2h2ihgfe2cba31.af2h3ih2ge2cba.9a21.a3hij2igfec2bcace3g3fea19.af2h2i2jigfec2b2ce3gf4eda18.ag2h2i2jigfec3bcd2fe2dc3dca17.ah6ih2gec4bd2e2c2b2cdca16.af2h3ijih2gec3bacdc4b2cdca16.ag4hijih2gec3babcb2a2bc2dca15.ag6hih3gec3b2a2b2a2bc3da15.ahi3hg2h3g2e2c2ba.2a.a2bc2dca14.agi3h6gfedc3ba3.ababc2dcba13.a5h3g3fed2c2ba2.2acb2c3dca13.ag4h3g3fe2dc3ba.ab4cd4ca12.aeg4h2g3f3e2dc2b2a2b2cb4c2ba12.af2g2h4g3f2e2dc15ba12.a3g2h4g3f2ed2c3b7ab4a12.af10g2f2e2dc3baba4.a.2aba11.a2g2h8g2fedc4b2a6.a3ba11.ag2h9gfe2dc4ba6.a3ba11.afg2h8g2fe2dc3ba7.a3ba11.a2gh8g2f2e2dc3ba6.a4ba10.afg2h8g2fe2dc4ba5.a5ba10.ag2h4g2h2g2f2e2dcb2aba6.a4ba9.af6g3h2g2f2edc2ba.a8.2abca9.a3gf3g3h2gf2e2dcba12.abca8.af2gf5gh2g2f2edc2ba12.a2ba7.ae3gf6g3f2e2dcba14.2a8.agh6ghg2f2e3dc2ba23.ag5h2ghgf3e2d2c2ba23.afg7hgf3e2d2c2ba24.a2g7hf2e2d2c3ba24.af2g5hgfe2dc5ba25.f3g4hgfe2dc4b26.";
export const RIGHT_HAND_RLE = "57.3a42.afgfa40.aef2gda39.aef2gea39.aef2gfda38.aef2gfea2.2a34.a2efgfec2aeda34.aef2gf2egfdca33.ade3gf2gec2ba33.af4g2fdcba34.ae3ghefdcba34.aef2gh2edca36.af2gh2edcba35.adghge2dcba35.adghgfedca37.aghgfedcba36.a3g2edc2ba34.aef2gf2ed2ba34.aef2g2fed2bca34.af2g2fed2bdba33.a4f2edcbdca33.a4f2edcb2dca32.a5f2edc2dca32.aef2g2f2ed3cba31.ae2ghg2fed2c3ba31.ag3hgf2ec5ba22.9ag3hg2fec5ba21.ae8f2g2hg2fed6ba19.ae6f5g2hg2f2e2c4ba18.ad2fed2f4gf5g2fed2c3ba18.ae2fedef3g2f2gh2g2fed3c2ba18.aegf2ed3efe2fgh2gf2ed3c3ba17.afg2fec5d2fgh2gf2e2d3c3ba16.afg2fedb4c2fg2hgf2e3d3c2ba16.afg2fdc4bcf2g2hgf4d5cba16.afgfedcb3ae2f3gfe2d6cdcba14.ad6fed2ae3fg2fe3d2cd4cba14.adef3g3feae2fg2f3e2d5c4ba14.ad3ef3gf2e3fgf3e3d4c4ba14.a2c5de2fe3fg2f3e3d3c5ba13.a3b3cdfgfe7f3e3d3c4ba14.2a4bcd3e3f2g2f3e3d3c4ba15.adc2ab2cde7f3e3d4c4ba14.a2d5ac2e6f4e2d5c3ba15.adcbcaba2e7f3e3d4c4ba14.a3defecd5e2f5e2d5c3ba13.ade2d2e2f3e2fe3f4e2d6c3ba12.aefc4d7e4f2e3d6c3ba12.aefe4cefd5e3f2e3d2cb4c3ba11.aefgfc2bced10e4d2cb4c2ba11.ad2e2fdcbc2d9e4d2cb5c2ba10.a3d4edcb2d7e6d8c2ba10.ac4d2efbc5d3e7d4c2dc2ba11.ab4cdcba16d2c4dcba12.3abc2b2a2c5d4c11d2cba14.4a.ad10c13dca18.abd11c2de2de6dcba17.ac2db10cd6e5dcba18.dec4b5c2d8e4dcb.";
