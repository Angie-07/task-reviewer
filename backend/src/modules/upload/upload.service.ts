import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const BUCKET = 'videos';

@Injectable()
export class UploadService {
  private readonly supabase;

  constructor(private readonly config: ConfigService) {
    this.supabase = createClient(
      this.config.get<string>('SUPABASE_URL')!,
      this.config.get<string>('SUPABASE_KEY')!,
    );
  }

  /** Guarda un video (ya anonimizado) en Supabase Storage y devuelve su URL pública. */
  async storeVideo(body: Buffer, ext: string, contentType: string): Promise<string> {
    const uniquePart = randomUUID().replaceAll('-', '');
    const path = `submissions/${Date.now()}-${uniquePart}.${ext}`;

    const { error } = await this.supabase.storage
      .from(BUCKET)
      .upload(path, body, { contentType, upsert: false });

    if (error)
      throw new InternalServerErrorException(`Upload failed: ${error.message}`);

    const { data } = this.supabase.storage.from(BUCKET).getPublicUrl(path);
    return data.publicUrl;
  }
}
