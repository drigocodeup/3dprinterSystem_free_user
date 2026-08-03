# Anet Lab — painel USB para Anet A8

Interface web para controlar uma Anet A8 com firmware Repetier diretamente pelo
USB. A impressora foi identificada como `USB-SERIAL CH340 (COM13)` e respondeu
corretamente em `115200 baud`.

## Opção 1 — usar o painel publicado

1. Conecte e ligue a impressora.
2. Abra o painel em um computador usando **Google Chrome** ou **Microsoft Edge**:

   <https://anet-lab-usb.diguinho88.chatgpt.site>

3. Entre com a conta autorizada, caso seja solicitado.
4. Clique em **Conectar USB**.
5. Na janela do navegador, escolha `USB-SERIAL CH340 (COM13)`.
6. Aguarde o indicador mudar para **Conectada** e as temperaturas aparecerem.

O site não controla a impressora remotamente. Depois da autorização, a
comunicação acontece diretamente entre o navegador deste computador e a porta
USB.

## Opção 2 — executar localmente no Windows

### Requisitos

- Impressora ligada e conectada por USB.
- Node.js instalado.
- Google Chrome ou Microsoft Edge.

Abra o Prompt de Comando ou o PowerShell nesta pasta:

```text
C:\Users\CESS UFF\Projetos_CESS\Impressora3Dtronxy
```

Uma forma simples é abrir a pasta no Explorador de Arquivos, clicar na barra de
endereço, escrever `cmd` ou `powershell` e pressionar Enter.

### Primeira execução

#### Usando o Prompt de Comando — CMD

Se o terminal começa com uma linha semelhante a
`Microsoft Windows [versão ...]`, use estes comandos **sem `&`**:

```bat
cd /d "C:\Users\CESS UFF\Projetos_CESS\Impressora3Dtronxy"
"C:\Program Files\nodejs\npm.cmd" install
"C:\Program Files\nodejs\npm.cmd" run dev
```

#### Usando o PowerShell

No PowerShell, use:

```powershell
cd "C:\Users\CESS UFF\Projetos_CESS\Impressora3Dtronxy"
& "C:\Program Files\nodejs\npm.cmd" install
& "C:\Program Files\nodejs\npm.cmd" run dev
```

O terminal mostrará o endereço local. Normalmente será:

```text
http://127.0.0.1:3000
```

Abra esse endereço no Chrome ou Edge, clique em **Conectar USB** e escolha
`USB-SERIAL CH340 (COM13)`.

Mantenha a janela do PowerShell aberta enquanto estiver usando o painel. Para
encerrar o servidor, volte ao PowerShell e pressione `Ctrl+C`.

### Próximas execuções

Depois que as dependências já estiverem instaladas, basta executar um dos
blocos abaixo.

No Prompt de Comando — CMD:

```bat
cd /d "C:\Users\CESS UFF\Projetos_CESS\Impressora3Dtronxy"
"C:\Program Files\nodejs\npm.cmd" run dev
```

No PowerShell:

```powershell
cd "C:\Users\CESS UFF\Projetos_CESS\Impressora3Dtronxy"
& "C:\Program Files\nodejs\npm.cmd" run dev
```

Não é necessário repetir `npm install` em todas as execuções.

## Se a porta COM13 não aparecer

1. Feche Cura, Repetier-Host e qualquer outro programa que possa estar usando a
   porta serial.
2. Desconecte e conecte novamente o cabo USB.
3. Atualize a página e clique novamente em **Conectar USB**.
4. Confirme no Gerenciador de Dispositivos do Windows se aparece
   `USB-SERIAL CH340`.
5. Use Chrome ou Edge; Firefox não oferece a Web Serial API necessária.

Somente um programa pode usar a porta COM por vez.

## Controles disponíveis

- Leitura das temperaturas do bico e da mesa.
- Aquecimento e desligamento dos aquecedores.
- Movimento manual dos eixos X, Y e Z.
- Home dos eixos.
- Desativação dos motores para nivelamento manual.
- Controle da ventoinha.
- Extrusão e retração de filamento.
- Terminal para comandos G-code.
- Transmissão de arquivos `.gcode`, `.gco` e `.gc`.
- Progresso, camada atual, altura Z e estimativas de tempo do Cura.
- Checkpoint seguro ao concluir cada camada.
- Armazenamento local do arquivo para recuperação após desconexão.
- Geração assistida de G-code de recuperação.
- Cancelamento e parada de emergência.

## Progresso e recuperação após queda de energia

Quando o G-code contém os metadados normalmente gerados pelo Cura, o painel
mostra:

- Percentual concluído.
- Camada atual e total de camadas.
- Tempo decorrido.
- Tempo restante calculado.
- Estimativa original do Cura.
- Altura atual do eixo Z.

Na mudança de camada, o painel envia `M400` e aguarda todos os movimentos
pendentes terminarem. Somente depois grava no navegador um checkpoint seguro
com camada, Z, extrusão, posições, temperaturas e próximo comando.

O arquivo original fica armazenado no IndexedDB do navegador usado para
imprimir. Em caso de perda da conexão USB ou fechamento inesperado, abra
novamente o painel no **mesmo navegador e perfil**. O cartão **Impressão
interrompida detectada** mostrará o último checkpoint disponível.

O botão **Preparar retomada** gera um novo arquivo `.gcode` a partir da última
camada concluída. Antes de utilizá-lo:

1. Confirme que a peça continua firmemente presa à mesa.
2. Confirme que o eixo Z não caiu, não foi girado e não perdeu sua altura.
3. Garanta caminho livre para executar Home somente em X e Y.
4. Acompanhe presencialmente o reaquecimento e a aproximação do bico.

A retomada é assistida, não automática. Se a peça soltou, o Z mudou ou houver
dúvida sobre a posição física, descarte o checkpoint e reinicie a impressão.

## Segurança

- Perfil inicial: 200 × 200 × 250 mm.
- Bico limitado pela interface a 260 °C.
- Mesa limitada pela interface a 110 °C.
- Extrusão bloqueada abaixo de 170 °C.
- Home, descida do Z, comandos sensíveis e parada de emergência pedem
  confirmação.
- Não deixe uma impressão USB sem supervisão.
- Observe a primeira camada e mantenha acesso ao interruptor da impressora.
- O painel não substitui nivelamento, inspeção elétrica ou manutenção.

## Código-fonte do FreeCAD e do Ollama

Os repositórios oficiais foram baixados como clones rasos, sem o histórico
completo, nas pastas:

- `FreeCAD\` — código-fonte do modelador 3D.
- `Ollama\` — código-fonte do servidor local de modelos de linguagem.

Essas pastas estão ignoradas pelo Git deste painel porque cada uma já é um
repositório independente e ocupa centenas de megabytes.

Para atualizar futuramente, use o PowerShell:

```powershell
git -C ".\FreeCAD" pull --ff-only
git -C ".\Ollama" pull --ff-only
```

O código-fonte baixado **não equivale à instalação**. Para usar o FreeCAD e o
Ollama agora, prefira os instaladores oficiais para Windows. Não é necessário
compilar esses projetos para iniciar o desenvolvimento do agente.

No Windows, o método recomendado pela documentação do Ollama é baixar e
executar o `OllamaSetup.exe`. Depois da instalação, confirme:

```powershell
ollama --version
ollama
```

O comando exibido no site, `irm https://ollama.com/install.ps1 | iex`, também
instala o Ollama, mas executa diretamente um script obtido da internet. Para
este projeto, prefira o instalador assinado e visível.

A arquitetura proposta para o agente está em
[`docs/AGENTE_FREECAD.md`](docs/AGENTE_FREECAD.md).

## Código-fonte dos fatiadores

Também estão disponíveis como repositórios independentes e clones rasos:

- `CuraOpen\` — interface e recursos do UltiMaker Cura.
- `OrcaOpen\` — código-fonte do OrcaSlicer.

Para atualizar:

```powershell
git -C ".\CuraOpen" pull --ff-only
git -C ".\OrcaOpen" pull --ff-only
```

O procedimento simples `python -m venv`, `pip install -r requirements.txt` e
`python cura_app.py` não basta para a versão atual do Cura no Windows. O
ambiente oficial também requer Python 3.12+, Visual Studio/MSVC 2022+, CMake,
Ninja, Conan e dependências geradas pelo processo de construção.

O OrcaSlicer também é um projeto C++ grande e deve ser construído seguindo sua
documentação oficial. Para uso cotidiano, prefira os instaladores publicados
pelos projetos. Os códigos locais serão usados como referência para perfis,
configurações, recursos de fatiamento e integração do nosso agente.
