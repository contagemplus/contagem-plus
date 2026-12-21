import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeAdaptiveAttendanceYAxis } from "../chart-scale";

describe("Escala Adaptativa do Gráfico Evolução no Período", () => {
  it("1. cenário Estaca com média ~366: adapta o eixo Y para destacar nuances próximas à média", () => {
    const values = [342, 380, 333, 372, 360, 385, 392];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.equal(scale.isAdapted, true);
    assert.ok(scale.domain[0] >= 300, `Piso esperado >= 300, recebido ${scale.domain[0]}`);
    assert.ok(scale.domain[1] <= 425, `Teto esperado <= 425, recebido ${scale.domain[1]}`);
    assert.ok(scale.ticks.length >= 4 && scale.ticks.length <= 6);
    assert.ok(scale.ticks.every((t) => Number.isInteger(t)));
    assert.ok(scale.average > scale.domain[0] && scale.average < scale.domain[1]);
    assert.ok(Math.min(...values) > scale.domain[0]);
    assert.ok(Math.max(...values) < scale.domain[1]);
  });

  it("2. cenário Unidade média (~90 presentes): centraliza em torno de 90", () => {
    const values = [88, 95, 82, 91, 94];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.equal(scale.isAdapted, true);
    assert.equal(scale.average, 90);
    assert.deepEqual(scale.domain, [70, 110]);
    assert.deepEqual(scale.ticks, [70, 80, 90, 100, 110]);
  });

  it("3. cenário Ramo / Unidade pequena (~41 presentes): adapta sem perder folga", () => {
    const values = [35, 42, 38, 46, 44];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.equal(scale.isAdapted, true);
    assert.equal(scale.average, 41);
    assert.deepEqual(scale.domain, [30, 50]);
    assert.deepEqual(scale.ticks, [30, 35, 40, 45, 50]);
  });

  it("4. cenário séries pequenas / Visitantes: mantém base ancorada em zero", () => {
    const values = [2, 5, 1, 4, 3];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.equal(scale.isAdapted, false);
    assert.equal(scale.domain[0], 0);
    assert.ok(scale.domain[1] >= 6);
    assert.ok(scale.ticks.every((t) => Number.isInteger(t)));
  });

  it("5. cenário série constante ou ponto único: evita colapso e mantém faixa proporcional", () => {
    const constantScale = computeAdaptiveAttendanceYAxis([363, 363, 363]);
    assert.equal(constantScale.isAdapted, true);
    assert.equal(constantScale.average, 363);
    assert.ok(constantScale.domain[1] > constantScale.domain[0]);
    assert.ok(constantScale.domain[0] < 363 && constantScale.domain[1] > 363);

    const singlePointScale = computeAdaptiveAttendanceYAxis([363]);
    assert.equal(singlePointScale.isAdapted, true);
    assert.equal(singlePointScale.average, 363);
    assert.ok(singlePointScale.domain[0] < 363 && singlePointScale.domain[1] > 363);
  });

  it("6. cenário tudo zero ou lista vazia: retorna escala padrão [0, 4]", () => {
    const zerosScale = computeAdaptiveAttendanceYAxis([0, 0, 0]);
    assert.equal(zerosScale.isAdapted, false);
    assert.deepEqual(zerosScale.domain, [0, 4]);
    assert.deepEqual(zerosScale.ticks, [0, 1, 2, 3, 4]);

    const emptyScale = computeAdaptiveAttendanceYAxis([]);
    assert.equal(emptyScale.isAdapted, false);
    assert.deepEqual(emptyScale.domain, [0, 4]);
    assert.deepEqual(emptyScale.ticks, [0, 1, 2, 3, 4]);
  });

  it("7. cenário grande Estaca (1000+ pessoas): gera ticks redondos e 4 a 6 marcações", () => {
    const values = [1120, 1185, 1090, 1210, 1160];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.equal(scale.isAdapted, true);
    assert.ok(scale.domain[0] >= 1000);
    assert.ok(scale.domain[1] <= 1300);
    assert.ok(scale.ticks.length >= 4 && scale.ticks.length <= 6);
    assert.ok(Math.min(...values) > scale.domain[0]);
    assert.ok(Math.max(...values) < scale.domain[1]);
  });

  it("8. cenário queda brusca (outlier): garante que nenhum ponto seja cortado", () => {
    const values = [360, 375, 180, 370, 385];
    const scale = computeAdaptiveAttendanceYAxis(values);

    assert.ok(scale.domain[0] < 180, `Piso ${scale.domain[0]} deve estar abaixo de 180`);
    assert.ok(scale.domain[1] > 385, `Teto ${scale.domain[1]} deve estar acima de 385`);
    assert.ok(scale.ticks.length >= 4 && scale.ticks.length <= 6);
  });
});
