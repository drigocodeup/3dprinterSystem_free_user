# Agente local para FreeCAD

## Objetivo inicial

Permitir que o usuário descreva uma peça em linguagem natural, receba uma
proposta de operações paramétricas, revise o plano e autorize sua execução no
FreeCAD.

O agente não deve enviar G-code diretamente à impressora. A criação do modelo,
o fatiamento e o controle USB permanecem etapas separadas.

## Arquitetura proposta

```text
Usuário
  -> interface do agente
  -> Ollama (interpretação e geração do plano)
  -> validador determinístico
  -> confirmação do usuário
  -> adaptador Python do FreeCAD
  -> documento FCStd / exportação STL
  -> fatiador selecionado
  -> inspeção do G-code
  -> painel USB
```

### 1. Interface

Recebe o pedido, mostra dimensões, operações propostas, alertas e resultado.
Pode ser incorporada futuramente ao painel web existente.

### 2. Ollama

Transforma linguagem natural em um plano JSON restrito. O modelo não executa
Python, comandos do sistema, USB ou G-code diretamente.

Exemplo conceitual:

```json
{
  "document": "suporte",
  "operations": [
    {"type": "box", "name": "base", "length": 40, "width": 30, "height": 4},
    {"type": "cylinder", "name": "furo", "radius": 2.5, "height": 4},
    {"type": "cut", "base": "base", "tool": "furo"}
  ],
  "export": {"format": "stl", "path": "Modelos/suporte.stl"}
}
```

### 3. Validador

Aceita somente operações conhecidas, números finitos e dimensões dentro do
volume configurado. Bloqueia caminhos fora do projeto, código arbitrário,
comandos do sistema e operações USB. Toda alteração precisa de confirmação
antes da execução.

### 4. Adaptador FreeCAD

Traduz o plano validado para a API Python do FreeCAD. Deve criar um documento
paramétrico, salvar primeiro em `FCStd` e exportar uma cópia em `STL` quando
solicitado.

## Estrutura sugerida para a próxima etapa

```text
agent/
  README.md
  backend/
    app.py
    ollama_client.py
    schemas.py
    validator.py
    freecad_adapter.py
  prompts/
    system.txt
  tests/
    test_validator.py
  workspace/
    plans/
    outputs/
```

As pastas `FreeCAD\` e `Ollama\` contêm os projetos de terceiros. O código do
nosso agente deve ficar em `agent\`, sem modificar diretamente o núcleo desses
projetos. A integração com o FreeCAD será feita por sua API Python.

`CuraOpen\` e `OrcaOpen\` também são referências de terceiros. A primeira
integração de fatiamento deve chamar uma interface de linha de comando estável
e instalada separadamente, mantendo um adaptador próprio para cada fatiador.
Isso permitirá trocar Cura por OrcaSlicer sem alterar o restante do agente.

## Próximas decisões

1. Instalar os binários do FreeCAD e do Ollama para Windows.
2. Verificar CPU, RAM e GPU para escolher um modelo local adequado.
3. Criar o esquema JSON e o validador antes de conectar o modelo.
4. Implementar primeiro operações simples: caixa, cilindro, união, corte,
   chanfro e exportação.
5. Adicionar testes e uma visualização prévia antes de qualquer exportação.
6. Criar adaptadores separados para CuraEngine e OrcaSlicer.
7. Validar limites, temperaturas e comandos do G-code antes de liberá-lo ao
   painel USB.
