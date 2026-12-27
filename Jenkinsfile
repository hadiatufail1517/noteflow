pipeline {
  agent any
  options { skipDefaultCheckout(true); timestamps(); disableConcurrentBuilds() }
  triggers { githubPush() }
  parameters {
    string(name: 'REPOSITORY', defaultValue: 'hadiatufail/noteflow', description: 'Docker Hub namespace/noteflow')
    booleanParam(name: 'CLEANUP', defaultValue: false, description: 'Delete disposable lab namespaces and data after verification')
    string(name: 'VERIFY_MINUTES', defaultValue: '30')
  }
  environment { COMPOSE_PROJECT_NAME = 'noteflowci' }
  stages {
    stage('Code fetch') {
      steps {
        deleteDir()
        checkout scm
        sh 'echo "$GIT_URL $GIT_BRANCH"; git status -sb; git rev-parse HEAD; mkdir -p artifacts'
      }
    }
    stage('Build services') {
      steps { sh 'docker compose build identity notes frontend' }
    }
    stage('Unit tests') {
      steps {
        sh '''
          docker compose run --name nf-unit-$BUILD_NUMBER --no-deps identity npm test || failed=1
          docker cp nf-unit-$BUILD_NUMBER:/app/reports/unit/results.xml artifacts/unit.xml
          test -z "$failed"
        '''
      }
      post { always { junit 'artifacts/unit.xml' } }
    }
    stage('Frontend unit tests') {
      steps {
        sh '''
          docker run --rm -i -v "$WORKSPACE/frontend/src/utils/localStorage.js:/tmp/storage.mjs:ro" noteflowci-identity sh -e > artifacts/frontend.xml <<'SHELL'
cd /tmp
cat > storage.test.mjs <<'TEST'
import test from 'node:test';
import assert from 'node:assert/strict';
import { LS } from './storage.mjs';
const data = new Map();
globalThis.localStorage = { getItem: k => data.get(k), setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
test('frontend saves and removes a draft', () => {
  assert.equal(LS.set('draft', {title:'Lab'}), true);
  assert.deepEqual(LS.get('draft'), {title:'Lab'});
  LS.remove('draft');
  assert.equal(LS.get('draft'), null);
});
test('frontend recovers from corrupt storage', () => {
  data.set('draft', '{');
  assert.equal(LS.get('draft','empty'), 'empty');
});
TEST
node --test --test-reporter=junit storage.test.mjs
SHELL
        '''
      }
      post { always { junit 'artifacts/frontend.xml' } }
    }
    stage('Tag images') {
      steps {
        script { if (!(params.REPOSITORY ==~ /[a-z0-9_-]+\/[a-z0-9_-]+/)) { error('Set Docker Hub repository') } }
        sh 'for s in frontend notes identity; do docker tag noteflowci-$s "$REPOSITORY:$s-$BUILD_NUMBER"; done'
      }
    }
    stage('Functional tests') {
      steps {
        sh '''
          docker compose --profile e2e up -d --wait postgres identity notes frontend selenium
          docker compose --profile e2e run --rm functional
        '''
      }
      post { always { junit 'artifacts/selenium.xml' } }
    }
    stage('Docker Hub') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-noteflow', usernameVariable: 'DH_USER', passwordVariable: 'DH_TOKEN')]) {
          sh '''
            set +x
            export DOCKER_CONFIG=$(mktemp -d)
            trap 'rm -f "$DOCKER_CONFIG/config.json"; rmdir "$DOCKER_CONFIG"' EXIT
            printf %s "$DH_TOKEN" | docker login -u "$DH_USER" --password-stdin
            for s in frontend notes identity; do docker push "$REPOSITORY:$s-$BUILD_NUMBER"; done
            kubectl apply -f k8s/00-namespaces.yaml
            kubectl -n noteflow create secret generic registry --type=kubernetes.io/dockerconfigjson --from-file=.dockerconfigjson="$DOCKER_CONFIG/config.json" --dry-run=client -o yaml | kubectl apply -f -
          '''
        }
      }
    }
    stage('Minikube deployment') {
      steps {
        sh '''
          set +x
          kubectl -n noteflow get secret noteflow-secrets || kubectl -n noteflow create secret generic noteflow-secrets --from-literal=POSTGRES_PASSWORD=$(openssl rand -hex 20) --from-literal=AUTH_SECRET=$(openssl rand -hex 36) --from-literal=LLM_API_KEY=''
          kubectl apply -f k8s/01-app-config.yaml -f k8s/02-database.yaml
          kubectl -n noteflow rollout status deploy/postgres --timeout=180s
          for file in k8s/03* k8s/04*; do
            sed -e "s|hadiatufail/noteflow-identity-api:latest|$REPOSITORY:identity-$BUILD_NUMBER|" -e "s|hadiatufail/noteflow-notes-api:latest|$REPOSITORY:notes-$BUILD_NUMBER|" -e "s|hadiatufail/noteflow-frontend:latest|$REPOSITORY:frontend-$BUILD_NUMBER|" -e '/^      containers:/i\\      imagePullSecrets: [{ name: registry }]' "$file" | kubectl apply -f -
          done
          for d in identity-api notes-api frontend; do kubectl -n noteflow rollout status deploy/noteflow-$d --timeout=240s; done
          kubectl -n noteflow get pods,svc,pvc,hpa
        '''
      }
    }
    stage('Monitoring') {
      steps {
        sh '''
          set +x
          kubectl -n noteflow-monitoring get secret grafana-admin || kubectl -n noteflow-monitoring create secret generic grafana-admin --from-literal=password=$(openssl rand -hex 16)
          kubectl apply -f k8s/05-monitoring.yaml
          for d in grafana prometheus kube-state-metrics; do kubectl -n noteflow-monitoring rollout status deploy/$d --timeout=240s; done
        '''
      }
    }
    stage('Delayed lab cleanup') {
      when { expression { params.CLEANUP } }
      steps {
        sleep time: params.VERIFY_MINUTES.toInteger(), unit: 'MINUTES'
        sh '''
          kubectl delete -f k8s/05-monitoring.yaml --ignore-not-found
          kubectl delete -f k8s/00-namespaces.yaml --ignore-not-found
        '''
      }
    }
  }
  post {
    always {
      archiveArtifacts artifacts: 'artifacts/**', allowEmptyArchive: true
      sh '''
        docker rm -f nf-unit-$BUILD_NUMBER || true
        docker compose --profile e2e down -v --remove-orphans --rmi local
        for s in frontend notes identity; do docker image rm "$REPOSITORY:$s-$BUILD_NUMBER" || true; done
      '''
    }
  }
}

