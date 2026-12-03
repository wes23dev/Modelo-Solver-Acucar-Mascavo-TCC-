/**
 * Resolve o modelo PLIM do TCC (Subseção 4.4) direto no Google Planilhas,
 * usando o serviço de otimização linear do Google (LinearOptimizationService).
 *
 * O script lê os parâmetros da aba "Modelo", monta o modelo, resolve em duas
 * etapas (otimização lexicográfica) e escreve a solução nas células verdes:
 *   - dias de moagem: C25:N25
 *   - vendas por lote: C35:N43
 * As fórmulas da planilha calculam o resto (ruptura, estoque, conferências).
 * O status das duas etapas fica registrado na célula C67.
 * O menu também tem a opção de rodar os 22 cenários de uma vez.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Otimização')
    .addItem('Resolver modelo', 'resolverModelo')
    .addItem('Rodar os 22 cenários', 'rodarCenarios')
    .addToUi();
}

function resolverModelo() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Modelo');
  var NMES = 12, NSAFRA = 8, NLOTES = 9, GRANDE = 1e9;

  // ---------- Parâmetros (lidos da aba Modelo) ----------
  var phi = Number(sh.getRange('C5').getValue());   // φ
  var q   = Number(sh.getRange('C6').getValue());   // t de cana por dia
  var V   = Number(sh.getRange('C7').getValue());   // validade (meses)
  var E0  = Number(sh.getRange('C8').getValue());   // estoque inicial (kg)
  var C   = Number(sh.getRange('C9').getValue());   // cana disponível (t)
  var atr  = sh.getRange('C20:N20').getValues()[0]; // ATR usado
  var disp = sh.getRange('C24:N24').getValues()[0]; // dias disponíveis (Uₜ − Lₜ)
  var dem  = sh.getRange('C28:N28').getValues()[0]; // demanda

  var atrBase = sh.getRange('C19:J19').getValues()[0];
  var preenchidos = atrBase.filter(function (v) { return v !== '' && v !== null; }).length;
  if (preenchidos < NSAFRA) {
    aviso(sh, 'Preencha os 8 valores de ATR (linha 19) antes de resolver.');
    return;
  }

  // Etapa 1: minimiza a ruptura total.
  var etapa1 = resolver(1, null);
  if (!etapa1.sol.isValid()) {
    aviso(sh, 'Não encontrou solução. Status: ' + etapa1.sol.getStatus());
    return;
  }
  var zTotal = etapa1.sol.getObjectiveValue();
  // Etapa 2 (desempate): mantém a mesma ruptura total e empurra a falta
  // para os meses mais tardios, minimizando a soma de (13 − t)·Rₜ.
  var etapa2 = resolver(2, zTotal);
  var final = etapa2.sol.isValid() ? etapa2 : etapa1;
  var sol = final.sol, pares = final.pares;

  // ---------- Escrever a solução nas células verdes ----------
  var dias = [];
  for (var t = 1; t <= NMES; t++) {
    dias.push(t <= NSAFRA ? Math.round(sol.getVariableValue('d' + t)) : 0);
  }
  sh.getRange('C25:N25').setValues([dias]);

  var X = [];
  for (var s = 0; s < NLOTES; s++) {
    var linha = [];
    for (t = 1; t <= NMES; t++) linha.push(0);
    X.push(linha);
  }
  for (var i = 0; i < pares.length; i++) {
    var v = sol.getVariableValue(nomeX(pares[i][0], pares[i][1]));
    X[pares[i][0]][pares[i][1] - 1] = Math.abs(v) < 1e-6 ? 0 : v;
  }
  sh.getRange('C35:N43').setValues(X);
  SpreadsheetApp.flush();

  // ---------- Status das duas etapas ----------
  // OPTIMAL = solução ótima; FEASIBLE = viável, mas sem garantia de ótimo.
  var otimo = LinearOptimizationService.Status.OPTIMAL;
  var st1 = etapa1.sol.getStatus();
  var st2 = etapa2.sol.getStatus();
  var alerta = (st1 !== otimo || st2 !== otimo)
    ? ' | ATENÇÃO: solução sem garantia de ótimo' : '';
  aviso(sh, 'Etapa 1: ' + st1 + ' | Etapa 2: ' + st2 +
            ' | Ruptura total = ' + Math.round(zTotal) + ' kg' + alerta);

  function resolver(etapa, zMax) {
    var eng = LinearOptimizationService.createEngine();

    // ---------- Variáveis ----------
    // dₜ: dias de moagem, inteiros, entre 0 e os dias disponíveis
    // (restrição de dias disponíveis e janela de moagem)
    for (var t = 1; t <= NSAFRA; t++) {
      eng.addVariable('d' + t, 0, Math.max(Number(disp[t - 1]), 0),
                      LinearOptimizationService.VariableType.INTEGER);
    }
    // Rₜ: ruptura (contínua, ≥ 0). Etapa 1: soma das rupturas.
    // Etapa 2: soma ponderada (13 − t)·Rₜ.
    for (t = 1; t <= NMES; t++) {
      eng.addVariable('R' + t, 0, GRANDE);
      eng.setObjectiveCoefficient('R' + t, etapa === 1 ? 1 : 13 - t);
    }
    // xₛ,ₜ: vendas do lote s no mês t (contínuas, ≥ 0),
    // criadas só nos pares do conjunto K (validade)
    function ultimoMes(s) { return s === 0 ? V - 4 : s + V; }   // τₛ
    var pares = [];
    for (var s = 0; s < NLOTES; s++) {
      for (t = Math.max(s, 1); t <= Math.min(ultimoMes(s), NMES); t++) {
        eng.addVariable(nomeX(s, t), 0, GRANDE);
        pares.push([s, t]);
      }
    }

    // ---------- Restrições ----------
    // Atendimento da demanda: vendas do mês + ruptura = demanda
    for (t = 1; t <= NMES; t++) {
      var rDem = eng.addConstraint(Number(dem[t - 1]), Number(dem[t - 1]));
      rDem.setCoefficient('R' + t, 1);
      for (var i = 0; i < pares.length; i++) {
        if (pares[i][1] === t) rDem.setCoefficient(nomeX(pares[i][0], t), 1);
      }
    }
    // Destino dos lotes + produção: o que se vende do lote s
    // não passa do que foi produzido (estoque inicial no lote 0)
    for (s = 0; s < NLOTES; s++) {
      var rLote = eng.addConstraint(-GRANDE, s === 0 ? E0 : 0);
      for (i = 0; i < pares.length; i++) {
        if (pares[i][0] === s) rLote.setCoefficient(nomeX(s, pares[i][1]), 1);
      }
      if (s >= 1) rLote.setCoefficient('d' + s, -phi * Number(atr[s - 1]) * q);
    }
    // Disponibilidade de cana: cana moída na safra ≤ cana disponível
    var rCana = eng.addConstraint(-GRANDE, C);
    for (t = 1; t <= NSAFRA; t++) rCana.setCoefficient('d' + t, q);

    // Etapa 2: a ruptura total não pode passar da encontrada na etapa 1
    if (etapa === 2) {
      var rZ = eng.addConstraint(-GRANDE, zMax + 0.01);
      for (t = 1; t <= NMES; t++) rZ.setCoefficient('R' + t, 1);
    }

    eng.setMinimization();
    return { sol: eng.solve(60), pares: pares };
  }
}

function nomeX(s, t) { return 'x' + s + '_' + t; }

function aviso(sh, msg) {
  sh.getRange('B67').setValue('Status do otimizador (último Resolver)');
  sh.getRange('C67').setValue(msg);
  SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'Otimização', 10);
}

/**
 * Roda os 22 cenários do TCC (Subseção 4.7) em sequência e registra os
 * resultados na aba "Execução dos cenários". Ao final, a aba Modelo volta
 * para o cenário de referência.
 */
function rodarCenarios() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Modelo');
  var MESES = ['Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez', 'Jan', 'Fev', 'Mar'];

  // Valores do cenário de referência
  var REF = { C7: 6, C8: 0, C9: 1660, C10: 0, C11: 1, C12: 0 };
  var U_REF = [[22, 22, 21, 23, 21, 22, 23, 20]];   // C21:J21

  var cenarios = [
    [1,  'Referência', {}],
    [2,  'Chuva 5% uniforme', { C10: 0.05 }],
    [3,  'Chuva 10% uniforme', { C10: 0.10 }],
    [4,  'Chuva 15% uniforme', { C10: 0.15 }],
    [5,  'Chuva 20% uniforme', { C10: 0.20 }],
    [6,  'Chuva 5% concentrada', { C10: 0.05, C11: 2 }],
    [7,  'Chuva 10% concentrada', { C10: 0.10, C11: 2 }],
    [8,  'Chuva 15% concentrada', { C10: 0.15, C11: 2 }],
    [9,  'Chuva 20% concentrada', { C10: 0.20, C11: 2 }],
    [10, 'ATR −20%', { C12: -0.20 }],
    [11, 'ATR −10%', { C12: -0.10 }],
    [12, 'ATR +10%', { C12: 0.10 }],
    [13, 'Cana 1.458 t (plano otimizado)', { C9: 1458 }],
    [14, 'Cana 1.264 t (plano otimizado)', { C9: 1264 }],
    [15, 'Validade 4 meses', { C7: 4 }],
    [16, 'Validade 12 meses', { C7: 12 }],
    [17, 'Estoque inicial 15.000 kg', { C8: 15000 }],
    [18, 'Estoque inicial 30.000 kg', { C8: 30000 }],
    [19, '2 sábados a mais em setembro', { H21: 24 }],
    [20, 'Prática atual, cana 1.458 t', { C9: 1458, J21: 6 }],
    [21, 'Prática atual, cana 1.264 t', { C9: 1264, I21: 7, J21: 0 }],
    [22, 'Validade 3 meses', { C7: 3 }]
  ];

  function voltarReferencia() {
    for (var c in REF) sh.getRange(c).setValue(REF[c]);
    sh.getRange('C21:J21').setValues(U_REF);
  }

  var saida = [['Nº', 'Cenário', 'Ruptura total (kg)', 'Ruptura (% da demanda)',
                'Meses com ruptura', 'Dias moídos', 'Cana usada (t)',
                'Vendas fora da validade (kg)', 'Menor estoque (kg)',
                'Dias acima do disponível', 'Menor sobra Wₛ (kg)',
                'Menor ruptura Rₜ (kg)', 'Status do otimizador']];

  for (var k = 0; k < cenarios.length; k++) {
    var num = cenarios[k][0], nome = cenarios[k][1], mud = cenarios[k][2];
    voltarReferencia();
    for (var cel in mud) sh.getRange(cel).setValue(mud[cel]);
    SpreadsheetApp.flush();

    resolverModelo();
    SpreadsheetApp.flush();

    var rup = sh.getRange('C30:N30').getValues()[0];
    var meses = [];
    for (var t = 0; t < 12; t++) if (Number(rup[t]) > 0.5) meses.push(MESES[t]);

    saida.push([
      num, nome,
      Math.round(Number(sh.getRange('C62').getValue())),
      Number(sh.getRange('C63').getValue()),
      meses.length ? meses.join(', ') : '–',
      Number(sh.getRange('C64').getValue()),
      Number(sh.getRange('C59').getValue()),
      Math.round(Number(sh.getRange('C58').getValue())),
      Math.round(Number(sh.getRange('C61').getValue())),
      Number(sh.getRange('K58').getValue()),
      Number(sh.getRange('K59').getValue()),
      Number(sh.getRange('K60').getValue()),
      String(sh.getRange('C67').getValue())
    ]);
  }

  // Volta a aba Modelo para o cenário de referência e resolve de novo
  voltarReferencia();
  SpreadsheetApp.flush();
  resolverModelo();

  // Registra os resultados na aba "Execução dos cenários"
  var aba = ss.getSheetByName('Execução dos cenários') || ss.insertSheet('Execução dos cenários');
  aba.clear();
  aba.getRange(1, 1, saida.length, saida[0].length).setValues(saida);
  aba.getRange(1, 1, 1, saida[0].length).setFontWeight('bold');
  aba.getRange(2, 3, saida.length - 1, 1).setNumberFormat('#,##0');
  aba.getRange(2, 4, saida.length - 1, 1).setNumberFormat('0.0%');
  aba.getRange(2, 7, saida.length - 1, 1).setNumberFormat('#,##0.0');
  aba.autoResizeColumns(1, saida[0].length);

  ss.toast('Os 22 cenários foram executados. Veja a aba "Execução dos cenários".',
           'Otimização', 10);
}
