# Anet Lab — painel USB para Anet A8

Interface web local para controlar uma Anet A8/Repetier por Web Serial, testada
com o adaptador CH340 em 115200 baud.

## Executar

Use Chrome ou Microsoft Edge no computador conectado à impressora:

```powershell
npm install
npm run dev
```

Abra `http://127.0.0.1:5173`, clique em **Conectar USB** e selecione
`USB-SERIAL CH340 (COM13)`.

O navegador exige que a conexão serial seja iniciada por um clique do usuário.
Nenhum servidor recebe os comandos ou dados da impressora.

## Segurança

- Limites iniciais: 200 × 200 × 250 mm.
- Bico limitado a 260 °C e mesa a 110 °C.
- Extrusão bloqueada abaixo de 170 °C.
- Home, descida do Z, comandos sensíveis e parada de emergência pedem confirmação.
- O painel não substitui supervisão presencial, nivelamento ou inspeção elétrica.
