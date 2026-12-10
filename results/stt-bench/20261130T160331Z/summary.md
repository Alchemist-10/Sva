# STT model benchmark `20261130T160331Z`

> Historical result from the hackathon build (2026-11-30). Hosting and hardware differ from Sva 1.0 on Azure; re-measure before quoting.

Synthetic voices (eSpeak NG, Meta MMS-TTS) are weak evidence. Human recordings, if any, are in their own table.

Hardware: 13th Gen Intel(R) Core(TM) i7-1355U, 12 logical cores, 15.3 GiB RAM, Ubuntu 24.04.5 LTS (kernel 6.8.0-151-generic). faster-whisper 1.2.1, ctranslate2 4.9.1. Seed 32 (no sampling is seeded by the library; see notes).

Production load params: `{'cpu_threads': 4}`. Production decode params: `{'task': 'transcribe', 'vad_filter': True, 'beam_size': 1, 'condition_on_previous_text': False}`. Extra run: `{'task': 'transcribe', 'vad_filter': True, 'beam_size': 1, 'condition_on_previous_text': False, 'temperature': 0.0}` (1 repeat). Production run: 3 repeats.

## Models

| Model | Repo | Revision | License | Disk MiB | Load s | Peak RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| indicconformer-ml | [OpenVoiceOS/ai4bharat-indicconformer-ml-onnx](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-ml-onnx) | `e3c79c0a3383` | MIT (model card) | 131.3 | 1.21 | 523.0 |
| indicconformer-hi | [OpenVoiceOS/ai4bharat-indicconformer-hi-onnx](https://huggingface.co/OpenVoiceOS/ai4bharat-indicconformer-hi-onnx) | `8960b8611af5` | MIT (model card) | 131.3 | 1.44 | 548.1 |

## fixture / ml / espeak

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-ml | 3 | 0.842 | 1.0 | 0.842 | 67 | 0.36 | 4.39 | 0.13 | 0 |

## fixture / ml / mms

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-ml | 3 | 0.188 | 0.424 | 0.188 | 100 | 0.32 | 1.237 | 0.13 | 0 |

## fixture / hi / espeak

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-hi | 3 | 0.562 | 0.87 | 0.562 | 100 | 0.98 | 1.645 | 0.14 | 0 |

## fixture / hi / mms

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-hi | 3 | 0.031 | 0.129 | 0.031 | 100 | 0.58 | 0.962 | 0.18 | 0 |

## fixture / codemix / espeak

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-ml | 1 | 0.913 | 1.0 | 0.913 | 0 | 0.29 | 0.405 | 0.14 | 0 |
| indicconformer-hi | 1 | 1.0 | 1.0 | 1.0 | 0 | 0.68 | 0.756 | 0.13 | 0 |

## human / ml / human

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-ml | 3 | 0.107 | 0.357 | 0.107 | 100 | 0.36 | 0.922 | 0.12 | 0 |

## human / hi / human

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-hi | 1 | 0.2 | 0.278 | 0.2 | 100 | 1.42 | 1.575 | 0.14 | 0 |

## human / codemix / human

| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| indicconformer-hi | 1 | 1.07 | 1.182 | 1.07 | 0 | 0.81 | 0.822 | 0.14 | 0 |

## Per clip (first production run)

| Model | Clip | CER | Script | Median s | Transcript |
| --- | --- | --- | --- | --- | --- |
| indicconformer-ml | ml-consult-01 | 0.9009 | malayalam | 0.992 | മ വീണ്ടുംണം |
| indicconformer-ml | ml-consult-01.mms | 0.1043 | malayalam | 0.931 | മെറ്റ് പോറമിൻ അഞ്ഞൂർ മെില്ലിഗ്രാം ഒളിക ദിവസവും രാവിലെ ഭക്ഷണത്തിന് ശേഷമൊന്ന് കഴിക്കണം രണ്ടാ |
| indicconformer-ml | ml-intent-appointment | 1.0 | None | 0.363 |  |
| indicconformer-ml | ml-intent-appointment.mms | 0.2105 | malayalam | 0.297 | അടുത്ത അപ്പോയിന്റ്മെന്റ് എ എന്നാണ് |
| indicconformer-ml | ml-intent-symptom | 0.625 | malayalam | 0.326 | മുഗ തല വേദനണ്ട് |
| indicconformer-ml | ml-intent-symptom.mms | 0.25 | malayalam | 0.323 | ഇന്നലെ മുതൽ തലവേദന ഉണ്ട് |
| indicconformer-ml | ml-codemix-dose | 0.913 | malayalam | 0.288 | മോജിൻ ച്ല കാശച്ച |
| indicconformer-ml | ml-IN-appointment | 0.1579 | malayalam | 0.362 | എന്റെ അടുത്ത അപ്പോയിൻറ്മെൻറ് എ എന്നാണ് |
| indicconformer-ml | ml-IN-consult | 0.1622 | malayalam | 0.83 | മെറ്റ്മോര്ഫന് അഞ്ഞൂറ് മിലിഗ്രാം ഗുളിക ദിവസവും രാവിലെ ഭക്ഷണത്തിനുശേഷം ഒന്ന കഴിക്കണം രണ്ടാഴ് |
| indicconformer-ml | ml-IN-today | 0.0 | malayalam | 0.331 | ഇന്ന് ഏതൊക്കെ മരുന്ന് കഴിക്കണം |
| indicconformer-hi | hi-intent-dose | 0.3 | devanagari | 1.573 | ह सुबह की बमाने ली |
| indicconformer-hi | hi-intent-dose.mms | 0.0 | devanagari | 0.365 | आज सुबह की दवा ले ली |
| indicconformer-hi | hi-intent-observation | 0.6429 | devanagari | 0.421 | मैरीफा सीन शो जगा य सौ कीी |
| indicconformer-hi | hi-intent-observation.mms | 0.0294 | devanagari | 0.576 | मेरी फ़ास्टिंग शुगर आज एक सौ तीस थी |
| indicconformer-hi | hi-consult-01 | 0.7444 | devanagari | 0.985 | मिल्र की ले ल हैसे दिखा |
| indicconformer-hi | hi-consult-01.mms | 0.0638 | devanagari | 0.812 | मेट फ़र्मिन पांच सौ मिलीग्राम की एक कोरी रोज़ नाश्ते के बाद लेनी है दो हफ़्ते बाद फिर से द |
| indicconformer-hi | hi-codemix-consult | 1.0 | None | 0.679 |  |
| indicconformer-hi | hi-IN-codemix | 1.0702 | devanagari | 0.808 | मेटफॉर्म इन फाइव हंड्रेड एमजी रोज ब्रेकफास्ट के बाद एक टैबलेट लेना है |
| indicconformer-hi | hi-IN-consult | 0.2 | devanagari | 1.424 | मेथमोर्फिन फाइव हंड्रेड मिलीग्राम की एक गोली रोज नाश्ते के बाद लेनी है दो हफ्ते बाद फिर से |
