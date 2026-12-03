# Modelo PLIM para planejamento da moagem e do estoque de açúcar mascavo

Este repositório contém o código e a planilha do Trabalho de Conclusão de Curso **"Otimização da Produção e do Estoque de Açúcar Mascavo diante da Sazonalidade da Cana-de-Açúcar"**:

- **Autor:** Wesley Vieira Martins de Andrade
- **Orientação:** Profa. Dra. Alessandra Martins Coelho
- **Instituição:** Bacharelado em Ciência da Computação, IF Sudeste MG, campus Rio Pomba, 2026

O modelo de Programação Linear Inteira Mista (PLIM) decide quantos dias moer em cada mês da safra e de quais lotes vender o açúcar em cada mês. O objetivo é minimizar a ruptura de estoque (demanda não atendida) ao longo de 12 meses. O modelo considera os dias perdidos por chuva, a variação mensal do ATR, a cana disponível e o prazo de validade do açúcar. Ele é resolvido dentro do Google Planilhas pelo serviço de otimização do Google Apps Script (`LinearOptimizationService`), sem instalar nenhum programa. A formulação completa está na Subseção 4.4 do TCC.

## Conteúdo

| Arquivo | Descrição |
|---|---|
| `Codigo.gs` | Código do modelo em Google Apps Script |
| `modelo_solver.xlsx` | Cópia da planilha usada no trabalho, com as abas **Leia-me**, **Modelo**, **Resultados** e **Execução dos cenários** |

## Requisitos

- Uma conta Google (Gmail).
- Navegador com acesso ao Google Drive.

## Como reproduzir

### 1. Abrir a planilha no Google Planilhas
1. Envie `modelo_solver.xlsx` para o seu Google Drive.
2. Abra o arquivo com o **Google Planilhas**.
3. Use **Arquivo → Salvar como Planilhas Google**.

A aba com os dados precisa se chamar **Modelo**, porque o script procura a aba por esse nome.

### 2. Inserir o código
1. Na planilha, abra **Extensões → Apps Script**.
2. Apague o conteúdo do arquivo `Código.gs` que aparece no editor.
3. Cole todo o conteúdo de `Codigo.gs` deste repositório.
4. Clique em **Salvar** (ícone de disquete).

### 3. Recarregar a planilha
Feche a aba do Apps Script e recarregue a planilha (F5). Na barra de menus deve aparecer o menu **Otimização**, com duas opções:
- **Resolver modelo:** resolve o cenário que estiver na aba Modelo.
- **Rodar os 22 cenários:** resolve, em sequência, todos os cenários analisados no TCC.

### 4. Resolver o modelo
1. Clique em **Otimização → Resolver modelo**.
2. Na primeira execução, o Google pede autorização para o script acessar a planilha. Clique em **Continuar** e escolha a sua conta.
3. Se aparecer o aviso de que o app não foi verificado pelo Google, clique em **Avançado** e depois em **Acessar Modelo (não seguro)**. O aviso aparece porque o script é pessoal e não foi publicado.
4. Clique em **Permitir** e execute **Otimização → Resolver modelo** novamente.

A resolução leva poucos segundos. Ao final, aparece um aviso no canto inferior da tela, e o status das duas etapas fica registrado na célula **C67**, por exemplo:

```
Etapa 1: OPTIMAL | Etapa 2: OPTIMAL | Ruptura total = 1816 kg
```

Se alguma etapa não retornar `OPTIMAL`, a mensagem traz o aviso **"ATENÇÃO: solução sem garantia de ótimo"**. Nesse caso, a solução é viável, mas não há garantia de que seja a melhor possível.

### 5. Ler o resultado
O script escreve a solução nas células verdes:
- **Linha 25 (C25:N25):** dias de moagem de cada mês ($d_t$)
- **C35:N43:** quanto do açúcar de cada lote é vendido em cada mês ($x_{s,t}$)

As fórmulas da planilha calculam, a partir da solução, a produção, as vendas, a ruptura, o açúcar que vence e o estoque de cada mês.

As vendas por lote ($x_{s,t}$) não são únicas: podem existir várias formas de distribuir as vendas entre os lotes com a mesma ruptura. Por isso, o plano de vendas por lote não deve ser lido como recomendação. Os resultados de interesse são os dias de moagem, a produção, o estoque e a ruptura.

### 6. Conferir a solução
O bloco de conferência (linhas 58 a 67) mostra se a solução respeita as restrições do modelo:

| Célula | Conferência | Valor esperado |
|---|---|---|
| C58 | Vendas fora do prazo de validade (kg), calculadas com os valores originais de $x_{s,t}$ | 0 |
| C59 e C60 | Cana moída na safra e cana disponível $C$ (t) | C59 ≤ C60 |
| C61 | Menor estoque ao final dos meses (kg) | ≥ 0 |
| K58 | Meses em que os dias de moagem passam dos dias disponíveis | 0 |
| K59 | Menor sobra de lote $W_s$ (kg) | ≥ 0 |
| K60 | Menor ruptura mensal $R_t$ (kg) | ≥ 0 |
| C66 e D66 | Quantidade de valores de ATR preenchidos e média do ATR | 8 e 137,03 |
| C67 | Status das duas etapas do otimizador | `OPTIMAL` nas duas |

## Estrutura da aba Modelo

| Célula ou linha | Conteúdo | Uso |
|---|---|---|
| C4 | Rendimento médio (kg de açúcar por t de cana) | Entrada |
| C5 | $\varphi$, fator de conversão do ATR (calculado com o ATR base) | Lido pelo script |
| C6 | $q$, cana moída por dia (t/dia) | Entrada, lido pelo script |
| C7 | $V$, prazo de validade (meses) | Entrada, lido pelo script |
| C8 | $E_0$, estoque inicial em abril (kg) | Entrada, lido pelo script |
| C9 | $C$, cana disponível na safra (t) | Entrada, lido pelo script |
| C10 | $\theta$, fração dos dias úteis perdida por chuva (aceita apenas valores entre 0 e 1) | Entrada |
| C11 | Distribuição da chuva (1 = uniforme, 2 = concentrada em abril, outubro e novembro) | Entrada |
| C12 | Fator do ATR | Entrada |
| C13 | $D$, demanda mensal (kg) | Entrada |
| C14 | Aviso quando $V \le 4$ e $E_0 > 0$ | Fórmula |
| Linha 19 | ATR base (Socicana, safra 2025/26) | Entrada |
| Linha 20 | ATR usado = ATR base × (1 + fator) | Lido pelo script |
| Linha 21 | $U_t$, dias úteis | Entrada |
| Linha 22 | Parcela de cada mês na distribuição concentrada (15%, 33% e 52%) | Entrada |
| Linha 23 | $L_t$, dias perdidos por chuva, calculados a partir de $\theta$ e limitados ao intervalo $0 \le L_t \le U_t$ | Fórmula |
| Linha 24 | Dias disponíveis = $U_t - L_t$ | Lido pelo script |
| Linha 25 | $d_t$, dias de moagem | **Saída do script** |
| Linha 28 | $D_t$, demanda | Lido pelo script |
| C35:N43 | $x_{s,t}$, vendas por lote | **Saída do script** |
| C58:C67 e K58:K60 | Bloco de conferência | Fórmulas |
| C67 | Status das duas etapas do otimizador | **Saída do script** |

As células em amarelo são as entradas que podem ser alteradas.

## Como o modelo é implementado no código

**Variáveis do otimizador**
- $d_t$: inteira, entre 0 e os dias disponíveis do mês, o que implementa a restrição de dias disponíveis e a janela de moagem.
- $R_t$: contínua e não negativa.
- $x_{s,t}$: contínua e não negativa, criada apenas para os pares de lote e mês permitidos pela validade, ou seja, quando o mês de venda vai de $s$ até $\tau_s = s + V$, com $\tau_0 = V - 4$ para o estoque inicial. Como não há produção de dezembro a março, são criados apenas os lotes 0 a 8.

**Restrições**
- **Atendimento da demanda:** a soma das vendas do mês mais a ruptura é igual à demanda.
- **Destino dos lotes e produção:** as vendas de cada lote não ultrapassam a sua produção, $\varphi \cdot ATR_s \cdot q \cdot d_s$. O que sobra é a parcela $W_s$. Para o estoque inicial (lote 0), o limite é $E_0$.
- **Disponibilidade de cana:** a cana moída na safra não ultrapassa a cana disponível $C$.

A produção $P_t$, o estoque $E_t$ e a sobra $W_s$ não são variáveis do otimizador. Eles são calculados pelas fórmulas da planilha a partir de $d_t$ e $x_{s,t}$.

**Resolução em duas etapas (otimização lexicográfica)**
1. **Etapa 1:** minimiza $\sum_t R_t$ e obtém a ruptura total mínima $Z^*$.
2. **Etapa 2:** acrescenta a restrição $\sum_t R_t \leq Z^* + 0{,}01$ (tolerância de 0,01 kg) e minimiza $\sum_t (13 - t)\,R_t$. Entre os planos com a mesma ruptura total, isso escolhe aquele em que a falta ocorre nos meses mais próximos do fim do horizonte.

Cada etapa tem limite de 60 segundos. O status das duas etapas é registrado na célula C67.

## Cenário de referência para conferência

Com os valores de referência, $\theta = 0\%$, distribuição uniforme, fator do ATR de 0%, $V = 6$, $E_0 = 0$, $C = 1.660$ t, $q = 9{,}1$ t/dia e $D = 15.000$ kg, o resultado deve ser:

| Indicador | Valor esperado |
|---|---|
| Status | OPTIMAL nas duas etapas |
| Dias de moagem | 174 (todos os dias úteis de abril a novembro) |
| Cana moída | 1.583,4 t |
| Açúcar produzido na safra | 178.184 kg |
| Estoque ao final de novembro | 58.184 kg |
| Ruptura total $Z$ | 1.816 kg (1,0% da demanda anual), em março |
| Conferências | Todas com 0 ou ≥ 0 |

## Os 22 cenários do TCC

A opção **Otimização → Rodar os 22 cenários** executa todos os cenários abaixo em sequência. Antes de cada um, a aba Modelo volta para os valores de referência, de modo que cada cenário altera apenas o fator indicado. Os resultados, com as conferências e o status das duas etapas, são registrados na aba **Execução dos cenários**. Ao final, a aba Modelo volta para o cenário de referência. A execução completa leva cerca de 1 a 2 minutos.

| Nº | Cenário | Alteração na aba Modelo | Ruptura total (kg) |
|---|---|---|---|
| 1 | Referência | nenhuma | 1.816 |
| 2 | Chuva 5% uniforme | C10 = 5% | 10.006 |
| 3 | Chuva 10% uniforme | C10 = 10% | 18.196 |
| 4 | Chuva 15% uniforme | C10 = 15% | 26.386 |
| 5 | Chuva 20% uniforme | C10 = 20% | 36.749 |
| 6 | Chuva 5% concentrada | C10 = 5% e C11 = 2 | 11.362 |
| 7 | Chuva 10% concentrada | C10 = 10% e C11 = 2 | 20.694 |
| 8 | Chuva 15% concentrada | C10 = 15% e C11 = 2 | 30.240 |
| 9 | Chuva 20% concentrada | C10 = 20% e C11 = 2 | 37.580 |
| 10 | ATR −20% | C12 = −20% | 37.453 |
| 11 | ATR −10% | C12 = −10% | 19.634 |
| 12 | ATR +10% | C12 = 10% | 0 |
| 13 | Cana 1.458 t (plano otimizado) | C9 = 1.458 | 13.497 |
| 14 | Cana 1.264 t (plano otimizado) | C9 = 1.264 | 32.520 |
| 15 | Validade 4 meses | C7 = 4 | 1.816 |
| 16 | Validade 12 meses | C7 = 12 | 1.816 |
| 17 | Estoque inicial 15.000 kg | C8 = 15.000 | 0 |
| 18 | Estoque inicial 30.000 kg | C8 = 30.000 | 0 |
| 19 | Dois sábados a mais em setembro | H21 = 24 | 0 |
| 20 | Prática atual, cana 1.458 t | C9 = 1.458 e J21 = 6 | 16.492 |
| 21 | Prática atual, cana 1.264 t | C9 = 1.264, I21 = 7 e J21 = 0 | 41.289 |
| 22 | Validade 3 meses | C7 = 3 | 15.000 |

Nos Cenários 20 e 21, a prática atual da unidade (moer em todos os dias úteis a partir de abril até acabar a cana) é representada pela redução dos dias úteis dos últimos meses de moagem: 1.458 t ÷ 9,1 t/dia ≈ 160 dias (abril a outubro mais 6 dias de novembro) e 1.264 t ÷ 9,1 t/dia ≈ 138 dias (abril a setembro mais 7 dias de outubro).

## Como citar

> ANDRADE, Wesley Vieira Martins de. **Modelo-Solver-Acucar-Mascavo-TCC-**: modelo PLIM para planejamento da moagem e do estoque de açúcar mascavo. Versão 1.0. [S. l.]: GitHub, 2026. Disponível em: https://github.com/wes23dev/Modelo-Solver-Acucar-Mascavo-TCC-. Acesso em: [data].
