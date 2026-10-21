pipeline {
    agent any

    environment {
        CI = 'true'
    }

    stages {
        stage('Install') {
            steps {
                sh 'npm ci --ignore-scripts'
            }
        }
        stage('Test') {
            steps {
                sh 'npm test'
            }
        }
    }

    post {
        always {
            echo "shipping-portal build finished: ${currentBuild.currentResult}"
        }
    }
}
