#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { HoldApiStack } from '../lib/hold-api-stack';

const app = new cdk.App();
new HoldApiStack(app, 'HoldApiStack', {});