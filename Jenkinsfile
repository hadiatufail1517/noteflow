pipeline {
  agent any
  triggers { githubPush() }
  options { timestamps(); disableConcurrentBuilds() }
  environment {
    REGISTRY = 'docker.io'
    IMAGE_TAG = "${env.BUILD_NUMBER}"
  }
  stages {
    stage('Checkout') {
      steps { checkout scm; sh 'echo "Repository: $GIT_URL"; echo "Branch: $(git branch --show-current)"; git status --short --branch; git rev-parse --short HEAD' }
    }
    stage('Build and unit tests') {
      steps {
        sh 'docker compose build identity notes frontend'
        sh '''set +e
docker compose run --name noteflow-unit-test --no-deps identity npm test
test_status=$?
mkdir -p backend/reports/unit
docker cp noteflow-unit-test:/app/reports/unit/results.xml backend/reports/unit/results.xml 2>/dev/null || true
docker rm noteflow-unit-test >/dev/null 2>&1 || true
exit "$test_status"'''
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'backend/reports/unit/results.xml'
        }
      }
    }
    stage('Functional tests') {
      steps {
        sh 'docker compose --profile e2e up -d postgres identity notes frontend selenium'
        sh 'docker compose --profile e2e run --rm functional'
      }
      post { always { archiveArtifacts allowEmptyArchive: true, artifacts: 'artifacts/**' } }
    }
    stage('Publish images') {
      when { branch 'main' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-noteflow', usernameVariable: 'DOCKERHUB_USER', passwordVariable: 'DOCKERHUB_TOKEN')]) {
          sh 'echo "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USER" --password-stdin'
          sh 'docker build -t hadiatufail/noteflow-frontend:$IMAGE_TAG frontend'
          sh 'docker build -t hadiatufail/noteflow-notes-api:$IMAGE_TAG backend'
          sh 'docker build -t hadiatufail/noteflow-identity-api:$IMAGE_TAG backend'
          sh 'docker push hadiatufail/noteflow-frontend:$IMAGE_TAG'
          sh 'docker push hadiatufail/noteflow-notes-api:$IMAGE_TAG'
          sh 'docker push hadiatufail/noteflow-identity-api:$IMAGE_TAG'
        }
      }
    }
    stage('Deploy to Minikube') {
      when { branch 'main' }
      steps {
        sh 'kubectl apply -f k8s/00-namespaces.yaml'
        sh 'kubectl get secret noteflow-secrets -n noteflow'
        sh 'kubectl get secret grafana-admin -n noteflow-monitoring'
        sh 'kubectl apply -f k8s/'
        sh 'kubectl set image deployment/noteflow-identity-api identity-api=hadiatufail/noteflow-identity-api:$IMAGE_TAG -n noteflow'
        sh 'kubectl set image deployment/noteflow-notes-api notes-api=hadiatufail/noteflow-notes-api:$IMAGE_TAG -n noteflow'
        sh 'kubectl set image deployment/noteflow-frontend frontend=hadiatufail/noteflow-frontend:$IMAGE_TAG -n noteflow'
        sh 'kubectl rollout status deployment/noteflow-identity-api -n noteflow --timeout=180s'
        sh 'kubectl rollout status deployment/noteflow-notes-api -n noteflow --timeout=180s'
        sh 'kubectl rollout status deployment/noteflow-frontend -n noteflow --timeout=180s'
        sh 'kubectl get pods,svc,hpa -n noteflow'
      }
    }
  }
  post {
    always { sh 'docker compose --profile e2e down --remove-orphans || true' }
  }
}
