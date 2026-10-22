// SKU / PDP code dictionary (source: PDP API code list for design CLRN349_01).
// SKU layout:
// <DESIGNREF>_MS<metal>MT<band width><ring size>MF<empty>CT<carat>ST<stone type><shape>SF<clarity><colour>[<cut grade>]<certificate><polish><symmetry><fluorescence>
// Each value: { en, de? } (de falls back to en). Metal values also carry the facet colour and karat.

const v = (en, de) => ({ en, de: de ?? en });
const metal = (en, de, colour, karat) => ({ ...v(en, de), colour, karat });

export const SKU_CODES = {
  'FEATURE-METAL': {
    '00': metal('9K White Gold', '9K Weißgold', 'White Gold', '9K'),
    '01': metal('9K Yellow Gold', '9K Gelbgold', 'Yellow Gold', '9K'),
    '02': metal('9K Rose Gold', '9K Rotgold', 'Rose Gold', '9K'),
    '08': metal('10K White Gold', '10K Weißgold', 'White Gold', '10K'),
    '09': metal('10K Yellow Gold', '10K Gelbgold', 'Yellow Gold', '10K'),
    '10': metal('10K Rose Gold', '10K Rotgold', 'Rose Gold', '10K'),
    '11': metal('14K White Gold', '14K Weißgold', 'White Gold', '14K'),
    '12': metal('14K Yellow Gold', '14K Gelbgold', 'Yellow Gold', '14K'),
    '13': metal('14K Rose Gold', '14K Rotgold', 'Rose Gold', '14K'),
    '03': metal('18K White Gold', '18K Weißgold', 'White Gold', '18K'),
    '04': metal('18K Yellow Gold', '18K Gelbgold', 'Yellow Gold', '18K'),
    '05': metal('18K Rose Gold', '18K Rotgold', 'Rose Gold', '18K'),
    // Two-tone: facet colour follows the shank
    '07': metal('18K White Gold Shank / Platinum (950) Head', '18k Weißgold Schaft/Platin Kopf', 'White Gold', '18K'),
    '14': metal('18K Yellow Gold Shank / Platinum (950) Head', '18k Gelbgold Schaft/Platin Kopf', 'Yellow Gold', '18K'),
    '15': metal('18K Rose Gold Shank / Platinum (950) Head', '18 Karat Roségold Schaft/Platin Kopf', 'Rose Gold', '18K'),
    '16': metal('Platinum (950)', '950 Platin', 'Platinum', 'Platinum'),
  },
  'FEATURE-BANDWIDTH': {
    '00': v('Delicate', 'Schmal'),
    '01': v('Classic', 'Mittel'),
    '02': v('Bold', 'Breit'),
  },
  'FEATURE-RINGSIZE': {
    '06': v('I', '48'),
    '14': v('M', '53'),
    '24': v('R', '59'),
    '34': v('W', '65'),
  },
  'FEATURE-CARAT': Object.fromEntries(
    [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.5, 1.7, 2, 2.5, 3].map((ct, i) => [
      String(i).padStart(2, '0'),
      { ...v(ct.toFixed(2)), value: ct },
    ])
  ),
  'FEATURE-STONETYPE': {
    '00': v('Natural Diamond', 'Natürlicher Diamant'),
    '02': v('Ruby', 'Rubin'),
    '03': v('Blue Sapphire', 'Blauer Saphir'),
    '04': v('Emerald', 'Smaragd'),
    '08': v('Moissanite', 'Moissanit'),
    '09': v('Black Diamond', 'Schwarzer Diamant'),
    '16': v('Lab Yellow Diamond'),
  },
  'FEATURE-SHAPE': {
    '00': v('Round', 'Runde'),
    '01': v('Princess', 'Prinzessin'),
    '02': v('Emerald', 'Smaragd'),
    '03': v('Marquise'),
    '04': v('Oval'),
    '05': v('Radiant'),
    '06': v('Pear', 'Tropfen'),
    '07': v('Heart', 'Herz'),
    '08': v('Cushion', 'Kissen'),
    '09': v('Asscher'),
  },
  'FEATURE-CLARITY': {
    '00': v('FL'),
    '01': v('IF'),
    '02': v('VVS1'),
    '03': v('VVS2'),
    '05': v('VS1'),
    '06': v('VS2'),
    '08': v('SI1'),
    '09': v('SI2'),
  },
  'FEATURE-COLOUR': {
    '00': v('D'),
    '01': v('E'),
    '03': v('F'),
    '04': v('G'),
    '06': v('H'),
    '07': v('I'),
    '09': v('J'),
    '10': v('K'),
    '11': v('L'),
  },
  'FEATURE-CERTIFICATE': {
    '00': v('DF'),
    '01': v('EGL/SGL'),
    '02': v('IGI/HRD'),
    '03': v('GIA'),
  },
  'FEATURE-POLISH': {
    '00': v('Excellent', 'Exzellent'),
    '01': v('Very Good', 'Sehr gut'),
    '02': v('Good', 'Gut'),
    '03': v('Fair', 'Befriedigend'),
  },
  'FEATURE-SYMMETRY': {
    '00': v('Excellent', 'Exzellent'),
    '01': v('Very Good', 'Sehr gut'),
    '02': v('Good', 'Gut'),
    '03': v('Fair', 'Befriedigend'),
  },
  'FEATURE-FLUORESCENCE': {
    '00': v('None', 'Keine'),
    '01': v('Faint', 'Schwach'),
    '02': v('Medium', 'Mittel'),
    '03': v('Strong', 'Stark'),
    '04': v('Very Strong', 'Sehr stark'),
  },
};

export function decode(featureId, code, language = 'en') {
  const value = SKU_CODES[featureId]?.[code];
  return value ? { ...value, name: value[language] ?? value.en } : null;
}
