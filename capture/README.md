# What we found in C:\Program Files\Google\Chrome\Application\chrome_proxy.exe

chrome_proxy.exe is a program for Windows, built for x86_64 (64-bit). Its internal names were removed (stripped), so most functions will have generated names.

Evidence ev_fdcfe2b38480e22dd041d06fe27f97a40e11b0b33c28d0154c894e95d6eb85f3.

```json
{
  "architecture": "x86_64",
  "bits": 64,
  "dotnet_arch": null,
  "entry_point": "0x140140f60",
  "format": "pe",
  "format_name": "PE (Windows)",
  "kind": "executable",
  "libraries": [
    "ADVAPI32.dll",
    "KERNEL32.dll",
    "SHELL32.dll",
    "USER32.dll",
    "USERENV.dll",
    "WINMM.dll",
    "api-ms-win-core-synch-l1-2-0.dll",
    "api-ms-win-core-winrt-l1-1-0.dll",
    "dbghelp.dll",
    "ole32.dll"
  ],
  "next_steps": [
    {
      "tool": "core_overview_show",
      "why": "a one-page summary: sections, imports, counts"
    },
    {
      "tool": "native_functions_list",
      "why": "every function we found"
    },
    {
      "tool": "native_strings_find",
      "why": "find text the program shows or uses"
    },
    {
      "tool": "native_function_study",
      "why": "a full dossier on one function (start with main or the entry point)"
    },
    {
      "tool": "core_feature_find",
      "why": "follow a word you see in the app to the code behind it"
    },
    {
      "tool": "native_pe_resources_list",
      "why": "icons, version information and the manifest"
    }
  ],
  "operating_system": "Windows",
  "plain_english": "chrome_proxy.exe is a program for Windows, built for x86_64 (64-bit). Its internal names were removed (stripped), so most functions will have generated names.",
  "recommended_toolsets": [
    "core",
    "native",
    "formats"
  ],
  "stripped": true,
  "symbol_table_stripped": true,
  "toolchain_hints": []
}
```

## Ghidra

Deep mode: Ghidra has analysed C:\Program Files\Google\Chrome\Application\chrome_proxy.exe (0 min), so decompiling it is quick.

## The game's own files

Folder: C:\Program Files\Google\Chrome\Application

- Textures and pictures: 8 files, 0.1 MB. For example:
  - 158.0.8127.109\VisualElements\Logo.png
- Settings and scripts: 8 files, 0.0 MB. For example:
  - chrome.VisualElementsManifest.xml
  - jidecimafobogahglicpmeajcaaaibib\2026.12.14.0\manifest.json
  - jidecimafobogahglicpmeajcaaaibib\2026.12.14.0\_metadata\verified_contents.json
  - 158.0.8127.109\vk_swiftshader_icd.json
  - 158.0.8127.109\WidevineCdm\manifest.json
  - 158.0.8127.109\MEIPreload\manifest.json
  - 158.0.8127.109\IwaKeyDistribution\manifest.json
  - 158.0.8127.109\Extensions\external_extensions.json
- Read-me and licence files: 1 files, 0.0 MB. For example:
  - 158.0.8127.109\WidevineCdm\LICENSE
