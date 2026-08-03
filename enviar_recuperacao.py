import sys
import time
from pathlib import Path

import serial

PORT = "COM17"
BAUD = 115200
GCODE = Path(__file__).with_name("suporte2_RECUPERACAO_A8PLUS.gcode")


def wait_ok(printer, line_number):
    while True:
        raw = printer.readline()
        if not raw:
            continue
        message = raw.decode("utf-8", errors="replace").strip()
        if message:
            print(f"<- {message}", flush=True)
        lowered = message.lower()
        if "error" in lowered or "fatal" in lowered or "thermal runaway" in lowered:
            raise RuntimeError(message)
        if lowered.startswith("ok"):
            return
        if lowered.startswith("resend"):
            raise RuntimeError(f"Firmware pediu reenvio na linha {line_number}: {message}")


def main():
    print(f"Abrindo {PORT} a {BAUD} baud...", flush=True)
    with serial.Serial(PORT, BAUD, timeout=2, write_timeout=10) as printer:
        time.sleep(3)
        printer.reset_input_buffer()
        total = sum(1 for _ in GCODE.open("r", encoding="utf-8", errors="ignore"))
        with GCODE.open("r", encoding="utf-8", errors="ignore") as source:
            for number, original in enumerate(source, 1):
                command = original.split(";", 1)[0].strip()
                if not command:
                    continue
                printer.write((command + "\r\n").encode("ascii", errors="ignore"))
                printer.flush()
                if number <= 20 or number % 1000 == 0:
                    print(f"[{number}/{total}] -> {command}", flush=True)
                wait_ok(printer, number)
    print("ARQUIVO ENVIADO E IMPRESSAO CONCLUIDA", flush=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("ENVIO INTERROMPIDO", flush=True)
        sys.exit(130)
    except Exception as exc:
        print(f"FALHA: {exc}", flush=True)
        sys.exit(1)
