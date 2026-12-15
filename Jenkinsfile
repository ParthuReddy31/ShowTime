// ShowTime DevSecOps pipeline.
// Scanners run as pinned containers, so the agent only needs: Docker, Node 22 (NodeJS plugin), git.
// Required Jenkins credentials (IDs):
//   dockerhub         - username/password for Docker Hub
//   github-push       - username/token with push rights to this repo (GitOps tag bump)
//   cosign-key        - secret file: cosign.key
//   cosign-password   - secret text: password for cosign.key
//   sonar-token       - configured inside the 'sonar-server' SonarQube installation
pipeline {
  agent any

  tools { nodejs 'node22' }

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    timeout(time: 60, unit: 'MINUTES')
  }

  parameters {
    booleanParam(name: 'RUN_DAST', defaultValue: true, description: 'Run OWASP ZAP baseline scan after deploy')
  }

  environment {
    REGISTRY      = 'docker.io/YOUR_DOCKERHUB_USER'
    API_IMAGE     = "${REGISTRY}/showtime-api"
    WEB_IMAGE     = "${REGISTRY}/showtime-web"
    APP_URL       = 'https://showtime.example.com'
    REPORTS       = 'reports'
    TRIVY_IMAGE   = 'aquasec/trivy:0.61.0'
    TRIVY_CACHE   = '-v trivy-cache:/root/.cache/trivy'
    // Fail the build on these severities; lower ones are reported but don't block.
    BLOCKING_SEVERITY = 'CRITICAL,HIGH'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          // The GitOps stage pushes a commit back to main; don't let it trigger an endless loop.
          def msg = sh(script: 'git log -1 --pretty=%B', returnStdout: true).trim()
          env.SKIP_BUILD = msg.contains('[skip ci]') ? 'true' : 'false'
          env.GIT_SHA = sh(script: 'git rev-parse --short=8 HEAD', returnStdout: true).trim()
          env.IMAGE_TAG = "${env.BUILD_NUMBER}-${env.GIT_SHA}"
          if (env.SKIP_BUILD == 'true') {
            currentBuild.result = 'NOT_BUILT'
            currentBuild.description = 'GitOps tag bump - skipped'
          }
        }
        sh 'mkdir -p $REPORTS'
      }
    }

    stage('Secret scan (Gitleaks)') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      steps {
        sh '''
          docker run --rm -v "$PWD":/repo zricethezav/gitleaks:v8.24.2 \
            detect --source /repo --config /repo/.gitleaks.toml \
            --report-format json --report-path /repo/$REPORTS/gitleaks.json --redact
        '''
      }
    }

    stage('Build & unit test') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      parallel {
        stage('API') {
          steps {
            dir('backend') {
              sh 'npm ci --no-audit --no-fund'
              sh 'npm run lint'
              sh 'npm test'
            }
          }
        }
        stage('Web') {
          steps {
            dir('frontend') {
              sh 'npm ci --no-audit --no-fund'
              sh 'npm run lint'
              sh 'npm test'
            }
          }
        }
      }
    }

    stage('SAST (SonarQube)') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      steps {
        script {
          def scanner = tool 'sonar-scanner'
          withSonarQubeEnv('sonar-server') {
            sh "${scanner}/bin/sonar-scanner -Dsonar.projectVersion=${env.IMAGE_TAG}"
          }
        }
      }
    }

    stage('Quality gate') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      steps {
        // Unlike a gate with abortPipeline:false, a failing gate actually stops the release.
        timeout(time: 10, unit: 'MINUTES') {
          waitForQualityGate abortPipeline: true
        }
      }
    }

    stage('Dependency & IaC scanning') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      parallel {
        stage('SCA: npm audit') {
          steps {
            sh '''
              (cd backend && npm audit --omit=dev --audit-level=high)
              (cd frontend && npm audit --omit=dev --audit-level=high)
            '''
          }
        }
        stage('SCA: OWASP Dependency-Check') {
          steps {
            dependencyCheck odcInstallation: 'DP-Check',
              additionalArguments: '--scan backend/package-lock.json --scan frontend/package-lock.json --format XML --format HTML --out reports --failOnCVSS 9'
            dependencyCheckPublisher pattern: 'reports/dependency-check-report.xml'
          }
        }
        stage('Trivy filesystem') {
          steps {
            sh '''
              docker run --rm $TRIVY_CACHE -v "$PWD":/src $TRIVY_IMAGE fs \
                --scanners vuln,secret --severity $BLOCKING_SEVERITY --ignore-unfixed \
                --ignorefile /src/.trivyignore --exit-code 1 \
                --format table --output /src/$REPORTS/trivy-fs.txt /src
            '''
          }
        }
        stage('IaC: Terraform + Helm + K8s') {
          steps {
            sh '''
              docker run --rm $TRIVY_CACHE -v "$PWD":/src $TRIVY_IMAGE config \
                --severity $BLOCKING_SEVERITY --exit-code 1 \
                --format table --output /src/$REPORTS/trivy-iac.txt /src
            '''
          }
        }
        stage('Dockerfile lint (Hadolint)') {
          steps {
            sh '''
              for f in backend/Dockerfile frontend/Dockerfile; do
                docker run --rm -i -v "$PWD/.hadolint.yaml":/.config/hadolint.yaml hadolint/hadolint:v2.12.0 < "$f"
              done
            '''
          }
        }
      }
    }

    stage('Build images') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      parallel {
        stage('API image') { steps { sh 'docker build --pull -t $API_IMAGE:$IMAGE_TAG backend' } }
        stage('Web image') { steps { sh 'docker build --pull -t $WEB_IMAGE:$IMAGE_TAG frontend' } }
      }
    }

    stage('Image scan & SBOM') {
      when { environment name: 'SKIP_BUILD', value: 'false' }
      steps {
        sh '''
          for img in $API_IMAGE $WEB_IMAGE; do
            name=$(basename $img)
            docker run --rm $TRIVY_CACHE -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD":/src $TRIVY_IMAGE image \
              --severity $BLOCKING_SEVERITY --ignore-unfixed --ignorefile /src/.trivyignore --exit-code 1 \
              --format table --output /src/$REPORTS/trivy-$name.txt $img:$IMAGE_TAG
            # CycloneDX SBOM: an inventory of every package shipped in the image.
            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD":/src anchore/syft:v1.22.0 \
              $img:$IMAGE_TAG -o cyclonedx-json=/src/$REPORTS/sbom-$name.cdx.json
          done
        '''
      }
    }

    stage('Push & sign') {
      when {
        allOf {
          environment name: 'SKIP_BUILD', value: 'false'
          branch 'main'
        }
      }
      steps {
        withCredentials([
          usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS'),
          file(credentialsId: 'cosign-key', variable: 'COSIGN_KEY'),
          string(credentialsId: 'cosign-password', variable: 'COSIGN_PASSWORD'),
        ]) {
          sh '''
            echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
            for img in $API_IMAGE $WEB_IMAGE; do
              docker push $img:$IMAGE_TAG
              # Sign the immutable digest, not the tag, and attach the SBOM as a signed attestation.
              digest=$(docker inspect --format='{{index .RepoDigests 0}}' $img:$IMAGE_TAG)
              name=$(basename $img)
              docker run --rm -e COSIGN_PASSWORD -e DOCKER_CONFIG=/docker \
                -v "$HOME/.docker":/docker:ro -v "$COSIGN_KEY":/cosign.key:ro -v "$PWD":/src \
                gcr.io/projectsigstore/cosign:v2.4.3 sign --yes --key /cosign.key "$digest"
              docker run --rm -e COSIGN_PASSWORD -e DOCKER_CONFIG=/docker \
                -v "$HOME/.docker":/docker:ro -v "$COSIGN_KEY":/cosign.key:ro -v "$PWD":/src \
                gcr.io/projectsigstore/cosign:v2.4.3 attest --yes --key /cosign.key \
                --type cyclonedx --predicate /src/$REPORTS/sbom-$name.cdx.json "$digest"
            done
          '''
        }
      }
    }

    stage('GitOps: bump image tags') {
      when {
        allOf {
          environment name: 'SKIP_BUILD', value: 'false'
          branch 'main'
        }
      }
      steps {
        withCredentials([usernamePassword(credentialsId: 'github-push', usernameVariable: 'GH_USER', passwordVariable: 'GH_TOKEN')]) {
          // ArgoCD watches helm/showtime; this commit is the deployment.
          sh '''
            docker run --rm -e TAG=$IMAGE_TAG -v "$PWD":/workdir mikefarah/yq:4.45.1 -i \
              '.backend.image.tag = strenv(TAG) | .frontend.image.tag = strenv(TAG)' helm/showtime/values.yaml
            git config user.email "ci@showtime.local"
            git config user.name "showtime-ci"
            git add helm/showtime/values.yaml
            git commit -m "deploy: showtime $IMAGE_TAG [skip ci]"
            repo=$(git config --get remote.origin.url | sed -E 's#https://##')
            git push "https://$GH_USER:$GH_TOKEN@$repo" HEAD:main
          '''
        }
      }
    }

    stage('DAST (OWASP ZAP)') {
      when {
        allOf {
          environment name: 'SKIP_BUILD', value: 'false'
          branch 'main'
          expression { params.RUN_DAST }
        }
      }
      steps {
        // Wait until ArgoCD has rolled out the new version before attacking it.
        timeout(time: 10, unit: 'MINUTES') {
          waitUntil(initialRecurrencePeriod: 15000) {
            script {
              def code = sh(script: "curl -s -o /dev/null -w '%{http_code}' $APP_URL/api/auth/login -X OPTIONS || true", returnStdout: true).trim()
              return code != '000' && code != '502' && code != '503'
            }
          }
        }
        // Passive baseline scan: findings mark the build UNSTABLE rather than failing a release that is already live.
        catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
          sh '''
            docker run --rm -u 0 -v "$PWD/$REPORTS":/zap/wrk ghcr.io/zaproxy/zaproxy:stable \
              zap-baseline.py -t $APP_URL -r zap-report.html -J zap-report.json -I
          '''
        }
      }
    }
  }

  post {
    always {
      archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
      publishHTML(target: [reportDir: 'reports', reportFiles: 'zap-report.html,dependency-check-report.html',
                           reportName: 'Security Reports', allowMissing: true, keepAll: true, alwaysLinkToLastBuild: true])
      sh 'docker image rm $API_IMAGE:$IMAGE_TAG $WEB_IMAGE:$IMAGE_TAG 2>/dev/null || true'
    }
    success {
      script {
        if (env.SKIP_BUILD == 'false') {
          slackSend(color: 'good', message: "ShowTime ${env.IMAGE_TAG} passed all gates :white_check_mark: ${env.BUILD_URL}")
        }
      }
    }
    unstable {
      slackSend(color: 'warning', message: "ShowTime ${env.IMAGE_TAG} deployed with DAST findings :warning: ${env.BUILD_URL}")
    }
    failure {
      slackSend(color: 'danger', message: "ShowTime build #${env.BUILD_NUMBER} FAILED at a security/quality gate :x: ${env.BUILD_URL}")
      emailext(
        subject: "FAILED: ShowTime #${env.BUILD_NUMBER}",
        body: "Build ${env.BUILD_URL} failed. Scan reports are attached.",
        to: 'you@example.com',
        attachmentsPattern: 'reports/*.txt',
        attachLog: true
      )
    }
    cleanup { cleanWs() }
  }
}
