/* GymFlow — catalogo esercizi (italiano). Espone GF_MUSCLES e GF_EXERCISES. Gli id sono slug stabili: non cambiarli. */
(function () {
  const MUSCLES = ['Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Avambracci', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome', 'Cardio', 'Corpo intero'];

  const B = 'Bilanciere', M = 'Manubri', MA = 'Macchina', C = 'Cavi', CL = 'Corpo libero', K = 'Kettlebell', E = 'Elastico', A = 'Altro';

  // [id, nome, attrezzo]
  const DATA = {
    'Petto': [
      ['panca-piana', 'Panca piana con bilanciere', B],
      ['panca-inclinata', 'Panca inclinata con bilanciere', B],
      ['panca-declinata', 'Panca declinata con bilanciere', B],
      ['panca-piana-manubri', 'Panca piana con manubri', M],
      ['panca-inclinata-manubri', 'Panca inclinata con manubri', M],
      ['croci-manubri', 'Croci con manubri', M],
      ['croci-inclinata-manubri', 'Croci su panca inclinata', M],
      ['croci-cavi', 'Croci ai cavi (cable fly)', C],
      ['croci-cavi-bassi', 'Croci ai cavi dal basso', C],
      ['pectoral-machine', 'Pectoral machine (pec deck)', MA],
      ['chest-press', 'Chest press', MA],
      ['chest-press-inclinata', 'Chest press inclinata', MA],
      ['push-up', 'Piegamenti sulle braccia', CL],
      ['dip-petto', 'Dip alle parallele (petto)', CL],
      ['pullover-manubrio', 'Pullover con manubrio', M]
    ],
    'Schiena': [
      ['trazioni', 'Trazioni alla sbarra', CL],
      ['trazioni-presa-neutra', 'Trazioni presa neutra', CL],
      ['trazioni-assistite', 'Trazioni assistite', MA],
      ['lat-machine', 'Lat machine presa larga', C],
      ['lat-machine-presa-stretta', 'Lat machine presa stretta', C],
      ['rematore-bilanciere', 'Rematore con bilanciere', B],
      ['rematore-manubrio', 'Rematore con manubrio', M],
      ['rematore-t-bar', 'Rematore T-bar', A],
      ['pulley-basso', 'Pulley basso (seated row)', C],
      ['low-row-macchina', 'Low row alla macchina', MA],
      ['pulldown-braccia-tese', 'Pulldown a braccia tese', C],
      ['stacco-da-terra', 'Stacco da terra', B],
      ['hyperextension', 'Iperestensioni (hyperextension)', A],
      ['face-pull', 'Face pull', C],
      ['shrug-manubri', 'Scrollate con manubri (shrug)', M]
    ],
    'Spalle': [
      ['military-press', 'Military press con bilanciere', B],
      ['lento-avanti-manubri', 'Lento avanti con manubri', M],
      ['shoulder-press-macchina', 'Shoulder press alla macchina', MA],
      ['arnold-press', 'Arnold press', M],
      ['alzate-laterali', 'Alzate laterali con manubri', M],
      ['alzate-laterali-cavi', 'Alzate laterali ai cavi', C],
      ['alzate-frontali', 'Alzate frontali con manubri', M],
      ['alzate-posteriori', 'Alzate posteriori su panca', M],
      ['reverse-pec-deck', 'Reverse pec deck (deltoidi posteriori)', MA],
      ['tirate-al-mento', 'Tirate al mento', B],
      ['push-press', 'Push press', B]
    ],
    'Bicipiti': [
      ['curl-bilanciere', 'Curl con bilanciere', B],
      ['curl-bilanciere-ez', 'Curl con bilanciere EZ', B],
      ['curl-manubri', 'Curl con manubri alternato', M],
      ['curl-a-martello', 'Curl a martello', M],
      ['curl-inclinata', 'Curl su panca inclinata', M],
      ['curl-concentrato', 'Curl concentrato', M],
      ['curl-scott', 'Curl alla panca Scott', B],
      ['curl-cavi', 'Curl ai cavi', C],
      ['curl-macchina', 'Curl alla macchina', MA]
    ],
    'Tricipiti': [
      ['french-press', 'French press (skull crusher)', B],
      ['french-press-manubrio', 'French press con manubrio', M],
      ['pushdown-cavi', 'Pushdown ai cavi', C],
      ['pushdown-corda', 'Pushdown con corda', C],
      ['panca-presa-stretta', 'Panca piana presa stretta', B],
      ['dip-tricipiti', 'Dip alle parallele (tricipiti)', CL],
      ['dip-panca', 'Dip su panca', CL],
      ['kickback-manubrio', 'Kickback con manubrio', M],
      ['estensioni-sopra-testa-cavo', 'Estensioni sopra la testa ai cavi', C],
      ['tricipiti-macchina', 'Tricipiti alla macchina', MA]
    ],
    'Avambracci': [
      ['wrist-curl', 'Wrist curl con bilanciere', B],
      ['reverse-wrist-curl', 'Reverse wrist curl', B],
      ['reverse-curl', 'Curl inverso', B],
      ['farmer-walk', 'Farmer walk', M],
      ['dead-hang', 'Dead hang alla sbarra', CL]
    ],
    'Quadricipiti': [
      ['squat', 'Squat con bilanciere', B],
      ['front-squat', 'Front squat', B],
      ['goblet-squat', 'Goblet squat', K],
      ['hack-squat', 'Hack squat', MA],
      ['leg-press', 'Leg press 45°', MA],
      ['leg-extension', 'Leg extension', MA],
      ['affondi-manubri', 'Affondi con manubri', M],
      ['affondi-camminati', 'Affondi camminati', M],
      ['affondi-bilanciere', 'Affondi con bilanciere', B],
      ['bulgarian-split-squat', 'Bulgarian split squat', M],
      ['step-up', 'Step-up su panca', M],
      ['squat-corpo-libero', 'Squat a corpo libero', CL],
      ['smith-squat', 'Squat al multipower', MA]
    ],
    'Femorali': [
      ['stacco-rumeno', 'Stacco rumeno', B],
      ['stacco-rumeno-manubri', 'Stacco rumeno con manubri', M],
      ['leg-curl-sdraiato', 'Leg curl sdraiato', MA],
      ['leg-curl-seduto', 'Leg curl seduto', MA],
      ['good-morning', 'Good morning', B],
      ['stacco-gamba-tesa', 'Stacco a gamba tesa', M],
      ['nordic-curl', 'Nordic hamstring curl', CL],
      ['leg-curl-in-piedi', 'Leg curl in piedi', MA]
    ],
    'Glutei': [
      ['hip-thrust', 'Hip thrust con bilanciere', B],
      ['hip-thrust-macchina', 'Hip thrust alla macchina', MA],
      ['glute-bridge', 'Glute bridge', CL],
      ['kickback-cavo', 'Kickback glutei al cavo', C],
      ['abductor-machine', 'Abductor machine', MA],
      ['adductor-machine', 'Adductor machine', MA],
      ['sumo-deadlift', 'Stacco sumo', B],
      ['kettlebell-swing', 'Kettlebell swing', K],
      ['donkey-kick', 'Donkey kick con elastico', E],
      ['camminata-laterale-elastico', 'Camminata laterale con elastico', E]
    ],
    'Polpacci': [
      ['calf-raise-in-piedi', 'Calf raise in piedi', MA],
      ['calf-raise-seduto', 'Calf raise da seduto', MA],
      ['calf-raise-leg-press', 'Calf raise alla leg press', MA],
      ['calf-raise-manubrio', 'Calf raise a una gamba con manubrio', M],
      ['salti-alla-corda-polpacci', 'Salti sul posto sulle punte', CL]
    ],
    'Addome': [
      ['plank', 'Plank', CL],
      ['plank-laterale', 'Plank laterale', CL],
      ['crunch', 'Crunch a terra', CL],
      ['crunch-cavi', 'Crunch ai cavi', C],
      ['crunch-macchina', 'Crunch alla macchina', MA],
      ['sit-up', 'Sit-up', CL],
      ['leg-raise', 'Sollevamento gambe alla sbarra', CL],
      ['leg-raise-terra', 'Sollevamento gambe a terra', CL],
      ['russian-twist', 'Russian twist', A],
      ['ab-wheel', 'Ab wheel rollout', A],
      ['mountain-climber', 'Mountain climber', CL],
      ['bicycle-crunch', 'Bicycle crunch', CL],
      ['woodchopper', 'Woodchopper ai cavi', C],
      ['dead-bug', 'Dead bug', CL]
    ],
    'Cardio': [
      ['corsa-tapis-roulant', 'Corsa sul tapis roulant', MA],
      ['camminata-inclinata', 'Camminata inclinata sul tapis roulant', MA],
      ['cyclette', 'Cyclette', MA],
      ['vogatore', 'Vogatore', MA],
      ['ellittica', 'Ellittica', MA],
      ['stair-climber', 'Scala (stair climber)', MA],
      ['corda', 'Salto con la corda', A],
      ['air-bike', 'Air bike', MA],
      ['corsa-all-aperto', 'Corsa all\'aperto', CL],
      ['nuoto', 'Nuoto', A]
    ],
    'Corpo intero': [
      ['burpee', 'Burpee', CL],
      ['clean-and-press', 'Clean and press', B],
      ['power-clean', 'Power clean', B],
      ['thruster', 'Thruster', B],
      ['kettlebell-snatch', 'Kettlebell snatch', K],
      ['turkish-get-up', 'Turkish get-up', K],
      ['battle-rope', 'Battle rope', A],
      ['wall-ball', 'Wall ball', A],
      ['jumping-jack', 'Jumping jack', CL],
      ['box-jump', 'Box jump', CL]
    ]
  };

  const list = [];
  const seen = new Set();
  MUSCLES.forEach(muscle => (DATA[muscle] || []).forEach(([id, name, equipment]) => {
    if (seen.has(id)) return; seen.add(id);
    list.push({ id, name, muscle, equipment });
  }));

  // esercizi che di solito si misurano a tempo (si può sempre cambiare, per scheda o durante l'allenamento)
  const TIMED = new Set(['plank', 'plank-laterale', 'dead-hang', 'farmer-walk', 'battle-rope', 'mountain-climber', 'camminata-laterale-elastico']);
  list.forEach(e => { if (TIMED.has(e.id) || e.muscle === 'Cardio') e.timed = true; });

  window.GF_MUSCLES = MUSCLES;
  window.GF_EXERCISES = list;
  window.GF_EQUIPMENT = [B, M, MA, C, CL, K, E, A];
})();
