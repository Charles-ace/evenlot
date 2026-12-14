import { SupportedLst } from "./config";

export interface DevnetLstConfig {
  mint: string;
  sponsorAta: string;
  decimals: number;
}

export const DEVNET_MINTS: Record<SupportedLst, DevnetLstConfig> = {
  "JitoSOL": {
    "mint": "6DA7oc1tn35YVCk8Z1hPcdaCadPQ33szsj8cQh2bGRzy",
    "sponsorAta": "VghLbjzd9wHSeiSDRXEChwYcBzvCioPEDJnumfN5uA7",
    "decimals": 9
  },
  "mSOL": {
    "mint": "3bqCs17tQTd3if7uQhswiPNG6rv6XTkuZwftqtGJCiFx",
    "sponsorAta": "8g6E4pCBXKAQ1uEYWHXzfENscbr7xNiMFsZ8es2vd35j",
    "decimals": 9
  },
  "bSOL": {
    "mint": "5bH83ctfE2ApCvVSioCtoeReKcw1kJqDVRGeuocGchx3",
    "sponsorAta": "9RVB7edy2gZnnN9nnssnHuFY3PWBiyg1FGEogYttpWYR",
    "decimals": 9
  }
};
