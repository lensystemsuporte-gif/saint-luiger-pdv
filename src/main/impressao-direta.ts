import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ErroNegocio } from './servicos/base'

// Envia bytes "crus" (RAW) para a fila da impressora do Windows, pelo winspool. Sem módulos nativos.
const SCRIPT = `param([string]$Impressora, [string]$Arquivo, [string]$Titulo)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class SlRawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { [MarshalAs(UnmanagedType.LPWStr)] public string pDocName; [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile; [MarshalAs(UnmanagedType.LPWStr)] public string pDataType; }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool OpenPrinter(string nome, out IntPtr h, IntPtr pd);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern int StartDocPrinter(IntPtr h, int nivel, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool WritePrinter(IntPtr h, byte[] dados, int n, out int escritos);
  public static void Enviar(string nome, byte[] dados, string titulo) {
    IntPtr h;
    if (!OpenPrinter(nome, out h, IntPtr.Zero)) throw new Exception("IMPRESSORA_NAO_ENCONTRADA " + Marshal.GetLastWin32Error());
    try {
      DOCINFO di = new DOCINFO(); di.pDocName = titulo; di.pDataType = "RAW";
      if (StartDocPrinter(h, 1, di) == 0) throw new Exception("STARTDOC " + Marshal.GetLastWin32Error());
      try {
        StartPagePrinter(h);
        int escritos;
        if (!WritePrinter(h, dados, dados.Length, out escritos) || escritos != dados.Length) throw new Exception("WRITE " + Marshal.GetLastWin32Error());
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
"@
[SlRawPrint]::Enviar($Impressora, [System.IO.File]::ReadAllBytes($Arquivo), $Titulo)
`

/** Manda os bytes ESC/POS direto para a impressora (Windows). Rejeita com mensagem simples se falhar. */
export function imprimirDireto(nomeImpressora: string, bytes: Uint8Array, titulo: string): Promise<void> {
  const pasta = mkdtempSync(join(tmpdir(), 'sl-imp-'))
  const ps1 = join(pasta, 'imprimir.ps1')
  const bin = join(pasta, 'cupom.bin')
  writeFileSync(ps1, '\ufeff' + SCRIPT, 'utf8')
  writeFileSync(bin, bytes)
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, nomeImpressora, bin, titulo], { windowsHide: true, timeout: 30_000 }, (erro, _saida, errSaida) => {
      try { rmSync(pasta, { recursive: true, force: true }) } catch { /* sem problema */ }
      if (!erro) return resolve()
      const t = String(errSaida || erro.message)
      reject(new ErroNegocio(/IMPRESSORA_NAO_ENCONTRADA/.test(t) ? 'Impressora não encontrada. Confira o nome em Caixas.' : `A impressora não aceitou o comprovante. Confira se está ligada, com papel e com a tampa fechada. (${t.split('\n')[0].slice(0, 80)})`))
    })
  })
}
