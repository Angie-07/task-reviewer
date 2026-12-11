import { PerformanceLevel } from '@prisma/client';

/** Rúbrica SIGNO (RÚBRICA SIGNO.docx): criterios y descriptor de cada nivel. */
export const CRITERIA: { name: string; levels: Record<PerformanceLevel, string> }[] = [
  {
    name: 'Explicación científica y vínculo teológico',
    levels: {
      AD: 'Explica con precisión científica cómo los microorganismos (bacterias, hongos) descomponen la materia orgánica, usando conceptos como biodegradación y transformación de nutrientes. Integra de manera profunda y coherente la relación con la Pascua, evidenciando reflexión crítica y sentido de fe.',
      A: 'Explica adecuadamente el proceso de descomposición con base científica y establece una relación clara con la Pascua.',
      B: 'Explica de manera general la descomposición, con algunas imprecisiones. La relación con la Pascua es superficial o poco clara.',
      C: 'Presenta ideas confusas o incorrectas sobre la descomposición. No logra vincularla con la Pascua.',
    },
  },
  {
    name: 'Relación con los ciclos del carbono y nitrógeno',
    levels: {
      AD: 'Relaciona de forma clara y fundamentada la descomposición con los ciclos del carbono y nitrógeno, explicando el reciclaje de nutrientes en el ecosistema.',
      A: 'Relaciona la descomposición con al menos uno de los ciclos (carbono o nitrógeno) de manera correcta.',
      B: 'Menciona los ciclos, pero con explicaciones incompletas o poco precisas.',
      C: 'No menciona o presenta errores en la relación con los ciclos biogeoquímicos.',
    },
  },
  {
    name: 'Calidad técnica del video (sin marca de agua)',
    levels: {
      AD: 'El video no presenta marca de agua, tiene excelente calidad visual y está bien editado.',
      A: 'El video no presenta marca de agua y tiene buena calidad visual.',
      B: 'Presenta leve deficiencia en calidad visual o edición.',
      C: 'Presenta marca de agua o deficiente calidad visual.',
    },
  },
  {
    name: 'Expresión oral (volumen, dicción y pronunciación)',
    levels: {
      AD: 'Voz clara, segura y bien modulada; excelente dicción y pronunciación que facilita la comprensión total del mensaje.',
      A: 'Voz clara y comprensible; adecuada dicción y pronunciación.',
      B: 'Presenta dificultades leves en volumen, dicción o pronunciación.',
      C: 'Voz poco audible o difícil de entender; deficiente dicción.',
    },
  },
  {
    name: 'Uso de imágenes y recursos visuales',
    levels: {
      AD: 'Las imágenes y recursos visuales son pertinentes, refuerzan la explicación científica y enriquecen el mensaje.',
      A: 'Las imágenes son adecuadas y relacionadas con el tema.',
      B: 'Algunas imágenes no están claramente relacionadas o aportan poco al contenido.',
      C: 'Las imágenes no guardan relación con el tema o no se incluyen.',
    },
  },
];
