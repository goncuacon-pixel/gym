// ===== RUTINA =====
// Edita aquí ejercicios, series, rangos, RIR, descansos y técnica.

// Tipos de material: unidad que se anota y salto por defecto
const EQ = {
  lado:  { label: 'kg/lado', step: 1.25, name: 'Discos (peso por lado)' },
  manc:  { label: 'kg c/u',  step: 2,    name: 'Mancuernas (cada una)' },
  maq:   { label: 'kg',      step: 5,    name: 'Máquina de placas' },
  polea: { label: 'kg',      step: 2.3,  name: 'Polea' },
};

// init = último peso conocido (antes del parón). null = hay que probar.
const EX = {
  smith_incl: { n: 'Press inclinado (Smith)', eq: 'lado', init: 8.75 },
  jalon_amp:  { n: 'Jalón al pecho amplio', eq: 'maq', init: 45 },
  banca_maq:  { n: 'Press banca (máquina)', eq: 'lado', init: 15 },
  remo_bajo:  { n: 'Remo bajo cerrado', eq: 'maq', init: 39 },
  laterales:  { n: 'Elevaciones laterales', eq: 'manc', init: 6 },
  bayesian:   { n: 'Bíceps bayesian (banco, mancuernas)', eq: 'manc', init: 6 },
  tri_polea:  { n: 'Tríceps polea hacia abajo (triángulo)', eq: 'polea', init: 15.8 },
  sentadilla: { n: 'Sentadilla libre', eq: 'lado', init: null },
  ext_cuad:   { n: 'Extensión de cuádriceps', eq: 'maq', init: null },
  curl_fem:   { n: 'Curl femoral', eq: 'maq', init: null },
  gemelo:     { n: 'Gemelo (escalón, mancuerna)', eq: 'manc', init: null },
  militar:    { n: 'Press militar (mancuernas)', eq: 'manc', init: 12 },
  remo_alto:  { n: 'Remo espalda alta (máquina)', eq: 'maq', init: 30 },
  jalon_neu:  { n: 'Jalón al pecho neutro', eq: 'maq', init: null, seed: ['jalon_amp', 0.9] },
  peck:       { n: 'Peck deck', eq: 'maq', init: 32 },
  posterior:  { n: 'Hombro posterior unilateral (polea)', eq: 'polea', init: 2.3 },
  predicador: { n: 'Bíceps predicador (máquina)', eq: 'maq', init: 20.3, step: 2.3 },
  katana:     { n: 'Tríceps katana (polea)', eq: 'polea', init: 6.8 },
};

// sets, min-max reps, rir [mín, máx], rest en segundos (0 = sin descanso, p. ej. 1.º de superserie)
// ss = letra de superserie, opt = ejercicio opcional, tech = indicación de técnica
const DAYS = [
  { id: 'torsoA', name: 'Torso A', items: [
    { ex: 'smith_incl', sets: 3, min: 6,  max: 10, rir: [1, 2], rest: 150 },
    { ex: 'jalon_amp',  sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120 },
    { ex: 'banca_maq',  sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120 },
    { ex: 'remo_bajo',  sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120, tech: 'Aprieta escápulas 1 s atrás' },
    { ex: 'laterales',  sets: 3, min: 12, max: 15, rir: [0, 1], rest: 90, tech: 'Última serie al fallo' },
    { ex: 'bayesian',   sets: 2, min: 10, max: 12, rir: [0, 1], rest: 0, ss: 'A', tech: 'Excéntrica 3 s' },
    { ex: 'tri_polea',  sets: 2, min: 10, max: 12, rir: [0, 1], rest: 90, ss: 'A' },
  ]},
  { id: 'piernaA', name: 'Pierna A', items: [
    { ex: 'sentadilla', sets: 3, min: 6,  max: 10, rir: [2, 2], rest: 180, tech: 'Baja controlado, profundidad cómoda. Nunca al fallo' },
    { ex: 'ext_cuad',   sets: 3, min: 10, max: 15, rir: [0, 0], rest: 90, tech: 'Excéntrica 3 s · al fallo' },
    { ex: 'curl_fem',   sets: 3, min: 10, max: 15, rir: [0, 1], rest: 90, tech: 'Excéntrica 3 s' },
    { ex: 'gemelo',     sets: 3, min: 12, max: 15, rir: [0, 0], rest: 75, opt: true, tech: 'Pausa 2 s abajo, estirado' },
  ]},
  { id: 'torsoB', name: 'Torso B', items: [
    { ex: 'militar',    sets: 3, min: 6,  max: 10, rir: [1, 2], rest: 150 },
    { ex: 'remo_alto',  sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120 },
    { ex: 'jalon_neu',  sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120 },
    { ex: 'peck',       sets: 3, min: 10, max: 15, rir: [0, 0], rest: 90, tech: 'Excéntrica 3 s · al fallo' },
    { ex: 'laterales',  sets: 3, min: 12, max: 15, rir: [0, 1], rest: 90 },
    { ex: 'posterior',  sets: 3, min: 12, max: 15, rir: [0, 0], rest: 60, tech: 'Al fallo, sin balanceo' },
  ]},
  { id: 'piernaB', name: 'Pierna B', items: [
    { ex: 'sentadilla', sets: 3, min: 8,  max: 12, rir: [2, 3], rest: 150, tech: 'Día ligero: el finde hay fútbol' },
    { ex: 'ext_cuad',   sets: 3, min: 12, max: 15, rir: [0, 1], rest: 90 },
    { ex: 'curl_fem',   sets: 3, min: 10, max: 15, rir: [1, 1], rest: 90 },
    { ex: 'gemelo',     sets: 3, min: 12, max: 15, rir: [0, 0], rest: 75, opt: true },
  ]},
  { id: 'brazos', name: 'Hombro y brazos', opt: true, items: [
    { ex: 'smith_incl', sets: 3, min: 8,  max: 12, rir: [1, 1], rest: 120 },
    { ex: 'laterales',  sets: 3, min: 12, max: 15, rir: [0, 0], rest: 90, tech: 'Al fallo' },
    { ex: 'posterior',  sets: 2, min: 12, max: 15, rir: [0, 0], rest: 60 },
    { ex: 'bayesian',   sets: 3, min: 10, max: 12, rir: [0, 1], rest: 0, ss: 'A' },
    { ex: 'tri_polea',  sets: 3, min: 10, max: 12, rir: [0, 1], rest: 90, ss: 'A' },
    { ex: 'predicador', sets: 3, min: 10, max: 12, rir: [0, 0], rest: 0, ss: 'B', tech: 'Excéntrica 3 s' },
    { ex: 'katana',     sets: 3, min: 10, max: 12, rir: [0, 0], rest: 90, ss: 'B' },
  ]},
];
