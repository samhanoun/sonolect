import { useRef, useState } from "react";
import {
  applyCaptureRetention,
  countExpiredCaptures,
  loadCaptureRetentionDays,
  retentionLabel,
  saveCaptureRetentionDays,
  type RetentionDays,
} from "../privacyControls";
