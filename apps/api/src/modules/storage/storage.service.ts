import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as AWS from 'aws-sdk';
import * as path from 'path';
import * as crypto from 'crypto';

export interface UploadOptions {
  bucket?: string;
  key?: string;
  contentType?: string;
  metadata?: Record<string, string>;
  expires?: number; // 预签名URL过期时间（秒）
}

export interface UploadResult {
  key: string;
  url: string;
  bucket: string;
  size: number;
  contentType: string;
  etag: string;
}

export interface PreSignedUrlResult {
  url: string;
  key: string;
  expires: Date;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: AWS.S3;
  private readonly defaultBucket: string;

  constructor(private readonly configService: ConfigService) {
    // 配置S3客户端（兼容MinIO）
    this.s3 = new AWS.S3({
      endpoint: this.configService.get<string>('S3_ENDPOINT'),
      accessKeyId: this.configService.get<string>('S3_ACCESS_KEY'),
      secretAccessKey: this.configService.get<string>('S3_SECRET_KEY'),
      region: this.configService.get<string>('S3_REGION', 'us-east-1'),
      s3ForcePathStyle: true, // MinIO需要
      signatureVersion: 'v4',
    });

    this.defaultBucket = this.configService.get<string>('S3_BUCKET', 'payment-platform');
  }

  /**
   * 上传文件
   */
  async uploadFile(
    file: Buffer | Uint8Array | string,
    options: UploadOptions = {}
  ): Promise<UploadResult> {
    const bucket = options.bucket || this.defaultBucket;
    const key = options.key || this.generateKey();
    const contentType = options.contentType || 'application/octet-stream';

    try {
      const uploadParams: AWS.S3.PutObjectRequest = {
        Bucket: bucket,
        Key: key,
        Body: file,
        ContentType: contentType,
        Metadata: options.metadata || {},
      };

      const result = await this.s3.upload(uploadParams).promise();

      this.logger.log(`File uploaded successfully: ${key}`);

      return {
        key,
        url: result.Location,
        bucket,
        size: Buffer.isBuffer(file) ? file.length : file.toString().length,
        contentType,
        etag: result.ETag,
      };
    } catch (error) {
      this.logger.error(`File upload failed: ${error.message}`);
      throw new BadRequestException(`Upload failed: ${error.message}`);
    }
  }

  /**
   * 生成预签名上传URL
   */
  async generatePreSignedUploadUrl(
    key: string,
    options: UploadOptions = {}
  ): Promise<PreSignedUrlResult> {
    const bucket = options.bucket || this.defaultBucket;
    const expires = options.expires || 3600; // 默认1小时

    try {
      const params = {
        Bucket: bucket,
        Key: key,
        Expires: expires,
        ContentType: options.contentType,
      };

      const url = await this.s3.getSignedUrlPromise('putObject', params);

      return {
        url,
        key,
        expires: new Date(Date.now() + expires * 1000),
      };
    } catch (error) {
      this.logger.error(`Failed to generate pre-signed upload URL: ${error.message}`);
      throw new BadRequestException(`Failed to generate upload URL: ${error.message}`);
    }
  }

  /**
   * 生成预签名下载URL
   */
  async generatePreSignedDownloadUrl(
    key: string,
    options: UploadOptions = {}
  ): Promise<PreSignedUrlResult> {
    const bucket = options.bucket || this.defaultBucket;
    const expires = options.expires || 3600; // 默认1小时

    try {
      const params = {
        Bucket: bucket,
        Key: key,
        Expires: expires,
      };

      const url = await this.s3.getSignedUrlPromise('getObject', params);

      return {
        url,
        key,
        expires: new Date(Date.now() + expires * 1000),
      };
    } catch (error) {
      this.logger.error(`Failed to generate pre-signed download URL: ${error.message}`);
      throw new BadRequestException(`Failed to generate download URL: ${error.message}`);
    }
  }

  /**
   * 删除文件
   */
  async deleteFile(key: string, bucket?: string): Promise<boolean> {
    const targetBucket = bucket || this.defaultBucket;

    try {
      await this.s3.deleteObject({
        Bucket: targetBucket,
        Key: key,
      }).promise();

      this.logger.log(`File deleted successfully: ${key}`);
      return true;
    } catch (error) {
      this.logger.error(`File deletion failed: ${error.message}`);
      return false;
    }
  }

  /**
   * 检查文件是否存在
   */
  async fileExists(key: string, bucket?: string): Promise<boolean> {
    const targetBucket = bucket || this.defaultBucket;

    try {
      await this.s3.headObject({
        Bucket: targetBucket,
        Key: key,
      }).promise();

      return true;
    } catch (error) {
      if (error.code === 'NotFound') {
        return false;
      }
      throw error;
    }
  }

  /**
   * 获取文件信息
   */
  async getFileInfo(key: string, bucket?: string): Promise<{
    size: number;
    lastModified: Date;
    contentType: string;
    etag: string;
    metadata: Record<string, string>;
  }> {
    const targetBucket = bucket || this.defaultBucket;

    try {
      const result = await this.s3.headObject({
        Bucket: targetBucket,
        Key: key,
      }).promise();

      return {
        size: result.ContentLength || 0,
        lastModified: result.LastModified || new Date(),
        contentType: result.ContentType || 'application/octet-stream',
        etag: result.ETag || '',
        metadata: result.Metadata || {},
      };
    } catch (error) {
      this.logger.error(`Failed to get file info: ${error.message}`);
      throw new BadRequestException(`File not found: ${key}`);
    }
  }

  /**
   * 列出文件
   */
  async listFiles(
    prefix?: string,
    bucket?: string,
    maxKeys: number = 1000
  ): Promise<{
    files: Array<{
      key: string;
      size: number;
      lastModified: Date;
      etag: string;
    }>;
    isTruncated: boolean;
    nextMarker?: string;
  }> {
    const targetBucket = bucket || this.defaultBucket;

    try {
      const result = await this.s3.listObjectsV2({
        Bucket: targetBucket,
        Prefix: prefix,
        MaxKeys: maxKeys,
      }).promise();

      const files = (result.Contents || []).map(obj => ({
        key: obj.Key || '',
        size: obj.Size || 0,
        lastModified: obj.LastModified || new Date(),
        etag: obj.ETag || '',
      }));

      return {
        files,
        isTruncated: result.IsTruncated || false,
        nextMarker: result.NextContinuationToken,
      };
    } catch (error) {
      this.logger.error(`Failed to list files: ${error.message}`);
      throw new BadRequestException(`Failed to list files: ${error.message}`);
    }
  }

  /**
   * 复制文件
   */
  async copyFile(
    sourceKey: string,
    destinationKey: string,
    sourceBucket?: string,
    destinationBucket?: string
  ): Promise<boolean> {
    const srcBucket = sourceBucket || this.defaultBucket;
    const destBucket = destinationBucket || this.defaultBucket;

    try {
      await this.s3.copyObject({
        Bucket: destBucket,
        Key: destinationKey,
        CopySource: `${srcBucket}/${sourceKey}`,
      }).promise();

      this.logger.log(`File copied successfully: ${sourceKey} -> ${destinationKey}`);
      return true;
    } catch (error) {
      this.logger.error(`File copy failed: ${error.message}`);
      return false;
    }
  }

  /**
   * 生成唯一的文件key
   */
  private generateKey(extension?: string): string {
    const timestamp = Date.now();
    const random = crypto.randomBytes(8).toString('hex');
    const ext = extension ? `.${extension}` : '';
    
    return `uploads/${timestamp}-${random}${ext}`;
  }

  /**
   * 根据文件名生成key
   */
  generateKeyFromFilename(filename: string, folder: string = 'uploads'): string {
    const ext = path.extname(filename);
    const basename = path.basename(filename, ext);
    const timestamp = Date.now();
    const random = crypto.randomBytes(4).toString('hex');
    
    return `${folder}/${basename}-${timestamp}-${random}${ext}`;
  }

  /**
   * 验证文件类型
   */
  validateFileType(filename: string, allowedTypes: string[]): boolean {
    const ext = path.extname(filename).toLowerCase();
    return allowedTypes.includes(ext);
  }

  /**
   * 获取存储统计信息
   */
  async getStorageStats(bucket?: string): Promise<{
    totalFiles: number;
    totalSize: number;
  }> {
    const targetBucket = bucket || this.defaultBucket;
    let totalFiles = 0;
    let totalSize = 0;
    let continuationToken: string | undefined;

    try {
      do {
        const result = await this.s3.listObjectsV2({
          Bucket: targetBucket,
          ContinuationToken: continuationToken,
        }).promise();

        totalFiles += result.KeyCount || 0;
        
        for (const obj of result.Contents || []) {
          totalSize += obj.Size || 0;
        }

        continuationToken = result.NextContinuationToken;
      } while (continuationToken);

      return { totalFiles, totalSize };
    } catch (error) {
      this.logger.error(`Failed to get storage stats: ${error.message}`);
      throw new BadRequestException(`Failed to get storage stats: ${error.message}`);
    }
  }
}
