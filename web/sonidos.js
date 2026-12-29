"use strict";

function createArcadeAudio(onUnavailable) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;

  let audio, noiseBuffer, output, start, duration, lastGame;
  let enabled = true;

  function silence() {
    if (!output) return;
    const now = audio.currentTime;
    output.gain.setValueAtTime(output.gain.value, now);
    output.gain.linearRampToValueAtTime(0, now + .006);
    output = null;
  }

  function unavailable() {
    enabled = false;
    silence();
    onUnavailable();
  }

  function toggle() {
    enabled = !enabled;
    if (!enabled) silence();
  }

  function play(...effects) {
    if (!enabled || !effects[0]) return;
    try {
      if (!audio) {
        audio = new Context();
        noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (audio.state !== "running") audio.resume().catch(unavailable);
    } catch {
      return unavailable();
    }
    silence();
    output = audio.createGain();
    output.gain.value = .085;
    output.connect(audio.destination);
    start = audio.currentTime;
    for (const effect of effects) {
      duration = 0;
      effect();
      start += (duration + 120) / 1000;
    }
  }

  function playGame(game) {
    if (game === lastGame || !games[game]) return;
    lastGame = enabled ? game : undefined;
    play(...Object.values(games[game]));
  }

  const levels = { square: .49, sawtooth: .68, triangle: .94, sine: .8, noise: 1.7 };

  function voice(type, delay, ms, from, to = from, level = 1, pan = 0) {
    const t = start + delay / 1000;
    const seconds = ms / 1000;
    const end = t + seconds;
    const envelope = audio.createGain();
    let source, pitch;
    if (type === "noise") {
      source = audio.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = .8;
      pitch = filter.frequency;
      source.connect(filter).connect(envelope);
    } else {
      source = audio.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(envelope);
    }
    pitch.setValueAtTime(from, t);
    if (from !== to) pitch.exponentialRampToValueAtTime(to, end);

    const stereo = pan && audio.createStereoPanner ? audio.createStereoPanner() : null;
    const peak = level * levels[type] * (stereo ? Math.SQRT2 : 1);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(peak, t + .002);
    envelope.gain.linearRampToValueAtTime(peak * .74, t + seconds * (type === "noise" ? .1 : .48));
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    if (stereo) {
      stereo.pan.value = pan;
      envelope.connect(stereo).connect(output);
    } else {
      envelope.connect(output);
    }
    source.start(t);
    source.stop(end);
    duration = Math.max(duration, delay + ms);
  }

  const pulse = (...args) => voice("square", ...args);
  const buzz = (...args) => voice("sawtooth", ...args);
  const tri = (...args) => voice("triangle", ...args);
  const sine = (...args) => voice("sine", ...args);
  const noise = (...args) => voice("noise", ...args);

  function hit(t, hz, pan = 0) {
    noise(t, 45, 3200, 620, .65, pan);
    tri(t, 95, hz, hz * .37, 1.2, pan);
  }
  function pop(t, hz, pan) {
    sine(t, 93, hz, hz * 3, 1, pan);
    noise(t, 29, 3200, 5600, .35, pan);
  }
  function card(t, pan) {
    noise(t, 83, 900, 6000, 1.1, pan);
    noise(t + 38, 42, 4600, 800, 1, pan);
    tri(t + 50, 42, 460, 200, .76, pan);
  }
  function blast(t, hz) {
    hit(t, hz * 2);
    buzz(t, 250, hz, 39, .9);
    noise(t, 350, 2400, 110, 1.35);
    noise(t + 85, 270, 730, 80, 1.1);
  }

  const games = {
    snake: {
      Bocado() {
        noise(0, 55, 3900, 950, .88);
        pulse(0, 62, 265, 158);
        pulse(60, 82, 610, 830);
        tri(128, 138, 1190, 1310);
      },
      Giro() {
        pulse(0, 48, 390, 390, 1, -.45);
        pulse(52, 50, 585, 585, 1, .45);
      },
      Choque() {
        hit(0, 310);
        [380, 275, 166, 93].forEach((hz, i) => buzz(45 + i * 64, 82, hz, hz * .65));
      }
    },
    bloques: {
      Giro() {
        pulse(0, 39, 670, 960);
        tri(35, 67, 315, 235);
      },
      Caída() {
        [490, 368, 275, 206].forEach((hz, i) => tri(i * 32, 42, hz));
        hit(120, 185);
        pulse(130, 102, 102, 74);
      },
      Línea() {
        hit(0, 230);
        for (let i = 0; i < 10; i++) {
          pulse(90 + i * 25, 42, 440 + i * 94, 490 + i * 94, .8, i / 7 - .65);
        }
        tri(341, 144, 1640, 1640, .65);
      }
    },
    batalla: {
      Láser() {
        [0, 118].forEach((t, i) => {
          const pan = i ? .42 : -.42;
          buzz(t, 182, 1700, 85, 1, pan);
          pulse(t, 123, 890, 115, .65, pan);
        });
      },
      Picado() {
        for (let i = 0; i < 8; i++) {
          const hz = 1050 * .81 ** i;
          buzz(i * 55, 80, hz, hz * .48, 1, .7 - i * .2);
        }
      },
      Impacto() {
        pulse(0, 76, 860, 290);
        blast(46, 147);
      }
    },
    comecocos: {
      Puntos() {
        for (let i = 0; i < 4; i++) {
          const t = i * 100;
          tri(t, 105, i % 2 ? 785 : 240, i % 2 ? 165 : 940, 1.1);
          pulse(t, 82, i % 2 ? 395 : 124, i % 2 ? 86 : 475, .55);
        }
      },
      Poder() {
        for (let i = 0; i < 5; i++) {
          pulse(i * 81, 87, 190 + i * 46, 510 + i * 150, .85);
        }
      },
      Fantasma() {
        tri(0, 238, 195, 1390);
        tri(128, 275, 675, 127);
        pulse(281, 131, 171, 108, .6);
      }
    },
    rana: {
      Salto() {
        pulse(0, 137, 165, 774);
        tri(65, 123, 488, 820);
        hit(231, 245);
      },
      Croar() {
        [0, 210].forEach(t => {
          for (let i = 0; i < 5; i++) buzz(t + i * 27, 35, 160 + i * 15, 80 + i * 11);
          tri(t, 150, 365, 193, .72);
        });
      },
      Agua() {
        noise(0, 265, 650, 5400, 1.05);
        pop(52, 214, -.45);
        pop(158, 370, .36);
        pop(225, 294, -.1);
      }
    },
    minas: {
      Casillas() {
        [0, 84, 150, 198, 231, 259].forEach((t, i) => {
          noise(t, 34, 2600, 620, .95);
          pulse(t, 38, 215 + 76 * i, 168 + 54 * i);
        });
      },
      Bandera() {
        hit(0, 378);
        tri(62, 132, 480, 1200);
        pulse(134, 101, 1020, 1020, .6);
      },
      Mina() {
        pulse(0, 54, 1170, 1170, .7);
        pulse(91, 54, 1170, 1170, .7);
        blast(192, 106);
      }
    },
    burbujas: {
      Lanzar() {
        sine(0, 247, 171, 1400);
        noise(0, 226, 520, 3800, .57);
        pop(208, 365, .2);
      },
      Estallar() {
        pop(0, 328, -.5);
        pop(87, 469, .1);
        pop(157, 630, .5);
      },
      Cascada() {
        [620, 480, 570, 405, 380, 260, 183].forEach((hz, i) => pop(i * 63, hz, i % 2 ? .4 : -.4));
      }
    },
    memoria: {
      Voltear() {
        card(0, 0);
        tri(46, 101, 395, 792, .76);
      },
      Fallo() {
        tri(0, 149, 344, 292);
        tri(132, 172, 245, 180);
        card(267, 0);
      },
      Pareja() {
        card(0, -.45);
        card(115, .45);
        sine(206, 262, 784);
        tri(238, 252, 1176, 1176, .75);
      }
    },
    marcianitos: {
      Marcha() {
        [0, 153, 281, 386].forEach((t, i) => {
          pulse(t, 80, 167 - 18 * i, 128 - 15 * i);
          tri(t, 92, 281 - 33 * i, 152 - 21 * i);
        });
      },
      Cañón() {
        noise(0, 134, 3700, 310, .8);
        pulse(0, 208, 345, 1480);
        noise(165, 118, 1070, 140);
      },
      Ovni() {
        for (let i = 0; i < 6; i++) {
          pulse(i * 83, 112, 462, 765, .73, -.65 + i * .26);
          tri(i * 83 + 43, 62, 610, 321);
        }
      }
    },
    tuberias: {
      Aleteo() {
        [0, 141].forEach(t => {
          noise(t, 98, 1150, 290, .85);
          tri(t, 112, 340, 1070);
        });
      },
      Paso() {
        noise(0, 153, 485, 3500, .6, -.35);
        sine(87, 96, 1220, 1480);
        sine(172, 154, 1680, 1650);
      },
      Golpe() {
        hit(0, 466);
        sine(6, 168, 975, 990, .52);
        buzz(143, 346, 488, 63);
      }
    },
    suma: {
      Deslizar() {
        noise(0, 174, 610, 3310, .92, -.48);
        hit(134, 275, .47);
      },
      Fusión() {
        tri(0, 131, 244, 444, .75, -.65);
        tri(0, 131, 680, 444, .75, .65);
        hit(95, 335);
        tri(124, 188, 888);
      },
      Meta() {
        [0, 98, 175, 229].forEach((t, i) => {
          tri(t, 97, 182 * 2 ** i, 190 * 2 ** i);
        });
        sine(309, 266, 730);
        sine(317, 219, 1460, 1460, .55);
      }
    },
    pong: {
      Peloteo() {
        pulse(0, 97, 444, 444, 1.35, -.7);
        pulse(184, 72, 696, 696, 1.1);
        pulse(338, 95, 359, 359, 1.35, .7);
      },
      Rebote() {
        tri(0, 85, 819, 715);
        pulse(0, 46, 932, 932, .6);
      },
      Punto() {
        pulse(0, 205, 132, 132);
        pulse(229, 79, 688);
        pulse(304, 125, 1032);
      }
    },
    solitario: {
      Barajar() {
        for (let i = 0; i < 15; i++) {
          noise(i * 23, 36, 1550 + i * 260, 760, .95, i % 2 ? -.38 : .38);
        }
        hit(386, 219);
      },
      Reparto() {
        for (let i = 0; i < 7; i++) card(i * 64, -.6 + i * .2);
      },
      "Al palo"() {
        card(0, 0);
        tri(75, 96, 659);
        sine(158, 218, 988);
      }
    },
    meteoritos: {
      Impulso() {
        buzz(0, 414, 62, 173, .88);
        for (let i = 0; i < 9; i++) noise(i * 39, 102, 390 + i * 112, 110, 1);
      },
      Ráfaga() {
        for (let i = 0; i < 3; i++) {
          pulse(i * 87, 100, 774, 166, .9, .4 - i * .4);
          noise(i * 87, 44, 4120, 975, .65);
        }
      },
      Romper() {
        blast(0, 96);
        [90, 153, 207, 284].forEach((t, i) => {
          const pan = i % 2 ? -.57 : .57;
          noise(t, 85, 1800 + 450 * i, 240, .91, pan);
          tri(t, 70, 460 + i * 111, 92, .8, pan);
        });
      }
    }
  };

  const ui = {
    coin() {
      noise(0, 58, 5100, 1020, .8);
      pulse(0, 76, 944, 962, .72);
      tri(77, 212, 1476, 1476, .8);
      sine(79, 152, 2214, 2214, .38);
    },
    inicio() { tri(0, 89, 350, 525); tri(72, 140, 700); },
    juegos() { [340, 510, 680].forEach((hz, i) => pulse(i * 49, 60, hz, hz, .8)); },
    instalacion() { tri(0, 124, 880, 230); hit(89, 285); tri(148, 106, 550); },
    video() { hit(0, 312); pulse(38, 84, 450, 900, .65); tri(105, 92, 900); },
    archivos() { noise(0, 91, 920, 4100, .9); pulse(61, 71, 490, 485, .94); },
    next() { tri(0, 56, 292, 515, .85, -.39); tri(48, 66, 637, 710, .85, .39); },
    prev() { tri(0, 56, 637, 515, .85, .39); tri(48, 66, 420, 292, .85, -.39); },
    close() { pulse(0, 47, 430, 362, .56); tri(42, 78, 280, 186, .8); },
    copied() { sine(0, 93, 735); sine(69, 168, 1102); },
    select() { tri(0, 119, 365, 264, .86); },
    url() { pulse(0, 58, 442, 442, .66); pulse(54, 58, 663, 663, .66); },
    zip() { noise(0, 113, 3700, 680, .62); hit(73, 350); },
    expand() { tri(0, 94, 285, 756, .79); },
    collapse() { tri(0, 94, 635, 211, .79); },
    repository() { [890, 666, 444].forEach((hz, i) => tri(i * 55, 76, hz)); hit(169, 210); },
    addon() { buzz(0, 144, 890, 155, .61); pop(138, 580, 0); }
  };

  return {
    get enabled() { return enabled; },
    toggle,
    playUI: name => play(ui[name]),
    playGame
  };
}
